import "server-only";
import type { Role } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/permissions";
import { getEnv } from "@/lib/env";
import { decryptStored, encryptStored } from "@/lib/auth/encryption-keys";

// Web Push: phone/desktop notifications that arrive even when the site is closed.
// The signing (VAPID) keys are created on first use and kept in the database (private key encrypted),
// so nothing has to be configured by hand.

const KEY_ROW = "vapid";
const MAX_DEVICES_PER_USER = 10;

interface VapidKeys { publicKey: string; privateKey: string }
let cachedKeys: VapidKeys | undefined;

export async function getVapidKeys(): Promise<VapidKeys> {
  if (cachedKeys) return cachedKeys;
  let row = await db.pushKeys.findUnique({ where: { id: KEY_ROW } });
  if (!row) {
    const webpush = (await import("web-push")).default;
    const fresh = webpush.generateVAPIDKeys();
    // Two servers starting at once: only the first insert wins, both then read the same row.
    await db.pushKeys.createMany({ data: [{ id: KEY_ROW, publicKey: fresh.publicKey, privateKeyEnc: encryptStored(Buffer.from(fresh.privateKey, "utf8")) }], skipDuplicates: true });
    row = await db.pushKeys.findUniqueOrThrow({ where: { id: KEY_ROW } });
  }
  cachedKeys = { publicKey: row.publicKey, privateKey: decryptStored(row.privateKeyEnc).toString("utf8") };
  return cachedKeys;
}

export interface SubscriptionInput { endpoint: string; keys: { p256dh: string; auth: string } }

/** Saves this device for the signed-in user. A device that was used by another account moves to this one. */
export async function saveSubscription(actor: Actor, input: SubscriptionInput): Promise<void> {
  const { endpoint, keys } = input;
  await db.pushSubscription.upsert({
    where: { endpoint },
    create: { userId: actor.id, endpoint, p256dh: keys.p256dh, auth: keys.auth },
    update: { userId: actor.id, p256dh: keys.p256dh, auth: keys.auth },
  });
  const extra = await db.pushSubscription.findMany({ where: { userId: actor.id }, orderBy: { createdAt: "desc" }, skip: MAX_DEVICES_PER_USER, select: { id: true } });
  if (extra.length > 0) await db.pushSubscription.deleteMany({ where: { id: { in: extra.map((e) => e.id) } } });
}

/** Removes the caller's own device (another account's device is left alone, silently). */
export async function removeSubscription(actor: Actor, endpoint: string): Promise<void> {
  await db.pushSubscription.deleteMany({ where: { userId: actor.id, endpoint } });
}

/** Where tapping the notification should open. */
export function targetUrl(role: Role, type: string, ids: { orderId?: string; parentOrderId?: string | null }): string {
  if (type === "SUGGESTION_UPDATED" && (role === "CUSTOMER" || role === "MERCHANT")) return role === "CUSTOMER" ? "/account/suggestions" : "/merchant/suggestions";
  if (role === "CUSTOMER") return ids.parentOrderId ? `/account/orders/${ids.parentOrderId}` : "/account/notifications";
  if (role === "MERCHANT") return ids.orderId ? `/merchant/orders/${ids.orderId}` : "/merchant/notifications";
  if (role === "DRIVER") return type.startsWith("DELIVERY_") || ids.orderId ? "/driver/tasks" : "/driver";
  return "/admin/notifications";
}

/** A notification can carry its own page (data.href, a path on this site). */
function hrefOf(data: unknown): string | undefined {
  if (data && typeof data === "object" && "href" in data) {
    const href = (data as { href: unknown }).href;
    if (typeof href === "string" && href.startsWith("/") && !href.startsWith("//")) return href;
  }
  return undefined;
}

function orderIdOf(data: unknown): string | undefined {
  if (data && typeof data === "object" && "orderId" in data && typeof (data as { orderId: unknown }).orderId === "string") return (data as { orderId: string }).orderId;
  return undefined;
}

/**
 * Sends the not-yet-pushed notifications with these keys. Each row is claimed first (pushedAt), so a
 * notification is pushed at most once even if this runs twice. Dead devices (404/410) are removed.
 * Never throws: push is a bonus on top of the in-app notification list.
 */
export async function pushNotifications(dedupeKeys: string[]): Promise<{ sent: number }> {
  let sent = 0;
  try {
    if (dedupeKeys.length === 0) return { sent };
    const rows = await db.notification.findMany({ where: { dedupeKey: { in: dedupeKeys }, pushedAt: null }, select: { id: true, userId: true, type: true, title: true, body: true, data: true } });
    if (rows.length === 0) return { sent };
    const claimed = await db.notification.updateMany({ where: { id: { in: rows.map((r) => r.id) }, pushedAt: null }, data: { pushedAt: new Date() } });
    if (claimed.count === 0) return { sent };

    const userIds = [...new Set(rows.map((r) => r.userId))];
    const devices = await db.pushSubscription.findMany({ where: { userId: { in: userIds } } });
    if (devices.length === 0) return { sent };
    const users = await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, role: true } });
    const roleOf = new Map(users.map((u) => [u.id, u.role]));
    const orderIds = [...new Set(rows.map((r) => orderIdOf(r.data)).filter((x): x is string => !!x))];
    const orders = orderIds.length ? await db.order.findMany({ where: { id: { in: orderIds } }, select: { id: true, parentOrderId: true } }) : [];
    const parentOf = new Map(orders.map((o) => [o.id, o.parentOrderId]));

    const webpush = (await import("web-push")).default;
    const keys = await getVapidKeys();
    const options = { vapidDetails: { subject: getEnv().APP_URL, publicKey: keys.publicKey, privateKey: keys.privateKey }, TTL: 60 * 60 * 12, urgency: "high" as const };

    for (const n of rows) {
      const role = roleOf.get(n.userId);
      if (!role) continue;
      const orderId = orderIdOf(n.data);
      const payload = JSON.stringify({ title: n.title, body: n.body, url: hrefOf(n.data) ?? targetUrl(role, n.type, { orderId, parentOrderId: orderId ? parentOf.get(orderId) : null }), tag: n.id });
      for (const d of devices.filter((x) => x.userId === n.userId)) {
        try {
          await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, payload, options);
          sent += 1;
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) await db.pushSubscription.deleteMany({ where: { id: d.id } });
        }
      }
    }
  } catch (err) {
    console.error("push: send failed", err instanceof Error ? err.message : err);
  }
  return { sent };
}

/** Check this account's registration, optionally sending a real, short-lived test to this device only. */
export async function checkDevice(actor: Actor, endpoint: string, test: boolean) {
  const device = await db.pushSubscription.findFirst({ where: { userId: actor.id, endpoint } });
  if (!device || !test) return { registered: Boolean(device), sent: false };
  const url = new URL(device.endpoint);
  if (url.protocol !== "https:" || url.port || url.username || url.password ||
      !/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)+notify\.windows\.com)$/.test(url.hostname)) {
    return { registered: true, sent: false };
  }
  const webpush = (await import("web-push")).default;
  const keys = await getVapidKeys();
  try {
    await webpush.sendNotification(
      { endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      JSON.stringify({ title: "روكيت • إشعار تجريبي", body: "الإشعارات شغالة على الجهاز ده.", url: actor.role === "MERCHANT" ? "/merchant/profile" : "/settings", tag: "rocket-test" }),
      { vapidDetails: { subject: getEnv().APP_URL, ...keys }, TTL: 60, urgency: "high", timeout: 6000 },
    );
    return { registered: true, sent: true };
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) {
      await removeSubscription(actor, endpoint);
      return { registered: false, sent: false };
    }
    return { registered: true, sent: false };
  }
}
