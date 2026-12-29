import "server-only";
import { after } from "next/server";
import type { Merchant, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { normalizeEgyptPhone } from "@/lib/auth/phone";
import type { Actor } from "@/lib/auth/permissions";
import { AuthorizationError } from "@/server/errors";

type ProviderConfig = { url: string; headers: Record<string, string>; name: string };

function config(): ProviderConfig | null {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return null;
  const provider = process.env.WHATSAPP_PROVIDER ?? "meta";
  const { WHATSAPP_PHONE_NUMBER_ID: id, WHATSAPP_TEMPLATE: name } = process.env;
  if (!id || !/^\d+$/.test(id) || !name || !/^[a-z0-9_]+$/.test(name)) return null;
  // Keep provider credentials isolated and restrict each credential to its own fixed host.
  if (provider === "kapso") {
    const key = process.env.KAPSO_API_KEY?.trim();
    if (!key) return null;
    return { url: `https://api.kapso.ai/meta/whatsapp/v24.0/${id}/messages`, headers: { "X-API-Key": key }, name };
  }
  const { WHATSAPP_TOKEN: token, WHATSAPP_GRAPH_VERSION: version } = process.env;
  if (provider !== "meta" || !token || !version || !/^v\d+\.\d+$/.test(version)) return null;
  return { url: `https://graph.facebook.com/${version}/${id}/messages`, headers: { Authorization: `Bearer ${token}` }, name };
}

export function whatsappConfigured() {
  return Boolean(config());
}

// Only the account holder may subscribe their own account phone. Public shop contact links are unrelated.
export async function setAlerts(actor: Actor, enabled: boolean) {
  if (actor.role !== "MERCHANT") throw new AuthorizationError();
  const user = await db.user.findUnique({ where: { id: actor.id }, select: { phone: true, status: true } });
  const phone = user?.status === "ACTIVE" && normalizeEgyptPhone(user.phone);
  if (enabled && !phone) return false;
  const result = await db.merchant.updateMany({
    where: { ownerId: actor.id, ...(enabled ? { status: "APPROVED" as const } : {}) },
    data: { whatsappOptInPhone: enabled && phone ? phone : null, whatsappOptInAt: enabled ? new Date() : null },
  });
  return result.count === 1;
}

export async function queueAlert(tx: Prisma.TransactionClient, shop: Pick<Merchant, "id" | "ownerId" | "whatsappOptInAt">, path: string) {
  if (!shop.whatsappOptInAt || !config()) return;
  await tx.merchantAlert.createMany({
    data: [{ path, merchantId: shop.id, ownerId: shop.ownerId, optInAt: shop.whatsappOptInAt }],
    skipDuplicates: true,
  });
  try {
    after(async () => { await dispatchAlerts(path); });
  } catch {
    // Outside a Next request the protected scheduler will drain the outbox.
  }
}

export async function dispatchAlerts(path?: string) {
  const settings = config();
  if (!settings) return { disabled: true };
  const rows = await db.merchantAlert.findMany({
    where: { ...(path ? { path } : {}), dueAt: { lte: new Date() } },
    orderBy: { dueAt: "asc" }, take: 10,
  });
  const results = await Promise.all(rows.map(async (row) => {
    // Claim once. A lost HTTP response is ambiguous, so never automatically resend it.
    const claim = await db.merchantAlert.updateMany({
      where: { path: row.path, attempts: row.attempts, dueAt: row.dueAt },
      data: { attempts: { increment: 1 }, dueAt: null, lastError: "IN_FLIGHT" },
    });
    if (!claim.count) return false;
    const shop = await db.merchant.findUnique({
      where: { id: row.merchantId },
      select: { status: true, ownerId: true, whatsappOptInAt: true, whatsappOptInPhone: true,
        owner: { select: { status: true, phone: true } } },
    });
    const phone = shop && normalizeEgyptPhone(shop.owner.phone);
    let lastError: string | null = "SKIPPED";
    let dueAt: Date | null = null;
    if (phone && shop?.owner.status === "ACTIVE" && shop.status === "APPROVED"
      && shop.ownerId === row.ownerId && shop.whatsappOptInPhone === phone && shop.whatsappOptInAt?.getTime() === row.optInAt.getTime()
      && /^(orders|wanted)\/[a-zA-Z0-9_-]+$/.test(row.path) && Date.now() - row.createdAt.getTime() < 3600000) {
      try {
        const res = await fetch(settings.url, {
          method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
          headers: { ...settings.headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            messaging_product: "whatsapp", to: phone.slice(1), type: "template",
            template: { name: settings.name, language: { code: "ar" }, components: [
              { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: row.path.replace("/", "-") }] },
            ] },
          }),
        });
        lastError = res.ok ? null : `HTTP_${res.status}`;
        if ((res.status === 429 || res.status >= 500) && row.attempts < 2) {
          dueAt = new Date(Date.now() + (row.attempts === 0 ? 60000 : 300000));
        }
      } catch {
        lastError = "UNKNOWN_DELIVERY";
      }
    }
    await db.merchantAlert.update({ where: { path: row.path }, data: { lastError, dueAt, acceptedAt: lastError ? null : new Date() } });
    return !lastError;
  }));
  return { checked: rows.length, accepted: results.filter(Boolean).length };
}
