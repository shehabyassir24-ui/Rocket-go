/** Phone push notifications (real PostgreSQL, web-push mocked). WARNING: truncates tables. Use a throwaway database. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Actor } from "@/lib/auth/permissions";

const sent: { endpoint: string; payload: string }[] = [];
const gone = new Set<string>();
vi.mock("web-push", () => ({
  default: {
    generateVAPIDKeys: () => ({ publicKey: "BPublicKeyForTests_abcdefghijklmnopqrstuvwxyz0123456789", privateKey: "private-key-for-tests" }),
    sendNotification: async (sub: { endpoint: string }, payload: string) => {
      if (gone.has(sub.endpoint)) throw Object.assign(new Error("gone"), { statusCode: 410 });
      sent.push({ endpoint: sub.endpoint, payload });
      return { statusCode: 201 };
    },
  },
}));

process.env.APP_URL ??= "http://localhost:3000";
process.env.SESSION_SECRET ??= "s".repeat(48);
process.env.DATA_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for integration tests");

const { db } = await import("@/lib/db");
const { checkDevice, getVapidKeys, pushNotifications, removeSubscription, saveSubscription, targetUrl } = await import("@/server/push/service");

let n = 0;
async function user(role: "CUSTOMER" | "MERCHANT"): Promise<Actor> {
  n += 1;
  const u = await db.user.create({ data: { phone: `+2017${String(n).padStart(8, "0")}`, name: `U${n}`, passwordHash: "x", role, status: "ACTIVE" } });
  return { id: u.id, role, isSuperAdmin: false, permissions: [] };
}
const keys = { p256dh: "p".repeat(40), auth: "a".repeat(16) };

beforeEach(async () => {
  await db.$executeRawUnsafe('TRUNCATE "PushSubscription","PushKeys","Notification","User" RESTART IDENTITY CASCADE');
  sent.length = 0;
  gone.clear();
});

describe("push notifications", () => {
  it("creates the signing keys once and keeps the private key encrypted", async () => {
    const k = await getVapidKeys();
    expect(k.privateKey).toBe("private-key-for-tests");
    const row = await db.pushKeys.findUniqueOrThrow({ where: { id: "vapid" } });
    expect(row.privateKeyEnc).not.toContain("private-key-for-tests");
    expect((await getVapidKeys()).publicKey).toBe(row.publicKey);
  });

  it("sends each new notification once to the owner's devices only, and forgets dead devices", async () => {
    const me = await user("CUSTOMER");
    const other = await user("CUSTOMER");
    await saveSubscription(me, { endpoint: "https://push.example/a", keys });
    await saveSubscription(me, { endpoint: "https://push.example/dead", keys });
    await saveSubscription(other, { endpoint: "https://push.example/b", keys });
    gone.add("https://push.example/dead");
    await db.notification.create({ data: { userId: me.id, type: "ORDER_APPROVED", title: "اتقبل", body: "طلبك اتقبل", dedupeKey: "k1" } });

    expect((await pushNotifications(["k1"])).sent).toBe(1);
    expect(sent.map((s) => s.endpoint)).toEqual(["https://push.example/a"]);
    expect(JSON.parse(sent[0]!.payload)).toMatchObject({ title: "اتقبل", body: "طلبك اتقبل", url: "/account/notifications" });
    expect(await db.pushSubscription.count({ where: { endpoint: "https://push.example/dead" } })).toBe(0);

    expect((await pushNotifications(["k1"])).sent).toBe(0); // already pushed
  });

  it("checks ownership and tests only the selected merchant phone", async () => {
    const owner = await user("MERCHANT");
    const other = await user("MERCHANT");
    const endpoint = "https://fcm.googleapis.com/fcm/send/mock";
    await saveSubscription(owner, { endpoint, keys });
    await saveSubscription(owner, { endpoint: endpoint + "2", keys });
    expect(await checkDevice(other, endpoint, true)).toEqual({ registered: false, sent: false });
    expect(await checkDevice(owner, endpoint, false)).toEqual({ registered: true, sent: false });
    expect(sent).toHaveLength(0);
    expect((await checkDevice(owner, endpoint, true)).sent).toBe(true);
    expect(sent.map((s) => s.endpoint)).toEqual([endpoint]);
    expect(JSON.parse(sent[0]!.payload).url).toBe("/merchant/profile");
    gone.add(endpoint);
    expect((await checkDevice(owner, endpoint, true)).registered).toBe(false);
    expect((await checkDevice(owner, endpoint, false)).registered).toBe(false);
  });

  it("a device moves to the account that signed in on it; removing only touches your own device", async () => {
    const a = await user("CUSTOMER");
    const b = await user("MERCHANT");
    await saveSubscription(a, { endpoint: "https://push.example/x", keys });
    await saveSubscription(b, { endpoint: "https://push.example/x", keys });
    expect((await db.pushSubscription.findUniqueOrThrow({ where: { endpoint: "https://push.example/x" } })).userId).toBe(b.id);
    await removeSubscription(a, "https://push.example/x");
    expect(await db.pushSubscription.count()).toBe(1);
    await removeSubscription(b, "https://push.example/x");
    expect(await db.pushSubscription.count()).toBe(0);
  });

  it("opens the right page", () => {
    expect(targetUrl("CUSTOMER", "ORDER_APPROVED", { orderId: "o1", parentOrderId: "p1" })).toBe("/account/orders/p1");
    expect(targetUrl("MERCHANT", "ORDER_MESSAGE", { orderId: "o1" })).toBe("/merchant/orders/o1");
    expect(targetUrl("DRIVER", "DELIVERY_ASSIGNED", { orderId: "o1" })).toBe("/driver/tasks");
    expect(targetUrl("ADMIN", "COMPLAINT_FILED", {})).toBe("/admin/notifications");
  });
});
