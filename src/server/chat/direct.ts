import "server-only";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/permissions";
import { consumeRateLimit } from "@/lib/rate-limit";
import { hasContactInfo } from "@/lib/wanted/rules";
import { NotFoundError } from "@/server/errors";
import { notifyInTx } from "@/server/notifications/service";
import { MAX_MESSAGE } from "./service";

export { MAX_MESSAGE };

async function participants(actor: Actor, requestId: string) {
  if (actor.role !== "CUSTOMER" && actor.role !== "MERCHANT") throw new NotFoundError();
  const customer = actor.role === "CUSTOMER";
  const r = await db.wantedRequest.findFirst({
    where: { id: requestId, targetMerchantId: { not: null }, closedByAdminId: null,
      ...(customer ? { customerId: actor.id } : { targetMerchant: { ownerId: actor.id } }) },
    select: {
      customerId: true, status: true, expiresAt: true, number: true,
      customer: { select: { name: true } },
      targetMerchant: { select: { ownerId: true, name: true, status: true } },
      offers: { where: { status: { in: ["PENDING", "ACCEPTED"] } }, select: { updatedAt: true }, take: 1 },
    },
  });
  if (!r?.targetMerchant) throw new NotFoundError();
  return {
    canSend: r.status === "OPEN" && r.expiresAt > new Date() && r.targetMerchant.status === "APPROVED",
    version: `${r.status}:${r.offers[0]?.updatedAt.toISOString() ?? ""}`,
    recipient: customer ? r.targetMerchant.ownerId : r.customerId,
    otherName: customer ? r.targetMerchant.name : r.customer.name.trim().split(/\s+/)[0],
    href: `/${customer ? "merchant" : "account"}/wanted/${requestId}`, number: r.number,
  };
}

export async function getThread(actor: Actor, requestId: string) {
  const { canSend, otherName, version } = await participants(actor, requestId);
  const rows = await db.directMessage.findMany({ where: { requestId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200 });
  const ids = rows.filter((m) => !m.readAt && m.senderId !== actor.id).map((m) => m.id);
  if (ids.length) await db.directMessage.updateMany({ where: { id: { in: ids }, readAt: null }, data: { readAt: new Date() } });
  return { canSend, otherName, version, messages: rows.reverse().map((m) => ({
    id: m.id, body: m.body, mine: m.senderId === actor.id, createdAt: m.createdAt.toISOString(), read: Boolean(m.readAt),
  })) };
}

export async function sendMessage(actor: Actor, requestId: string, text: string) {
  const body = text.trim();
  if (!body || body.length > MAX_MESSAGE || hasContactInfo(body)) return { ok: false, error: "INVALID_REQUEST" } as const;
  const p = await participants(actor, requestId);
  if (!p.canSend) return { ok: false, error: "CLOSED" } as const;
  if (!(await consumeRateLimit(`chat:${actor.id}`, 30, 60))) return { ok: false, error: "RATE_LIMITED" } as const;
  return db.$transaction(async (tx) => {
    const open = await tx.wantedRequest.updateMany({ where: { id: requestId, status: "OPEN", expiresAt: { gt: new Date() } }, data: { status: "OPEN" } });
    if (!open.count) return { ok: false, error: "CLOSED" } as const;
    await tx.directMessage.create({ data: { requestId, senderId: actor.id, body } });
    await notifyInTx(tx, {
      userId: p.recipient, type: "DIRECT_MESSAGE", title: `رسالة جديدة بخصوص الطلب رقم ${p.number}`,
      body: "افتح المحادثة على روكيت للرد.", data: { href: p.href }, dedupeKey: `direct-message:${requestId}:${p.recipient}:${Math.floor(Date.now() / 300000)}`,
    });
    return { ok: true } as const;
  });
}
