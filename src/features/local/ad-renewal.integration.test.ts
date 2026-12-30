import { expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { adAction } from "./actions";
import { config, amount } from "./data";

vi.mock("@/server/auth/guards", () => ({ requireUser: async () => ({ user: { id: "test-priority-owner" } }) }));
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: async () => true }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(url); } }));

it("rejects a stale price and saves a pending upgrade without changing the original campaign", async () => {
  const author = "test-priority-owner";
  const start = new Date(), end = new Date(+start + 86400000);
  const c = await config();
  const ad = await db.localAd.create({
    data: { author, title: "Test", detail: "test", phone: "test", image: "test", days: 1, start, end, status: "live", cost: 3000 },
  });
  try {
    const form = new FormData();
    for (const [k, v] of Object.entries({ op: "renew", id: ad.id, days: "7", placement: "priority", cost: String(amount(c, 7)) })) form.set(k, v);
    await expect(adAction(form)).rejects.toThrow("error=");
    expect(await db.localAd.count({ where: { author } })).toBe(1);
    const cost = amount(c, 7, true);
    form.set("cost", String(cost));
    await expect(adAction(form)).rejects.toThrow(/^\/ads\?mine=1$/);
    expect(await db.localAd.findUnique({ where: { id: ad.id } })).toEqual(ad);
    expect(await db.localAd.findFirst({ where: { author, priority: true } })).toMatchObject({
      cost, days: 7, start: end, status: "draft", end: null, receipt: null,
    });
  } finally {
    await db.localAd.deleteMany({ where: { author } });
  }
});
