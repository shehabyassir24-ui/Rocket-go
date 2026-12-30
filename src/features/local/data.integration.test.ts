import { expect, it } from "vitest";
import { db } from "@/lib/db";
import { amount, defaults, getRoom, activeAds } from "./data";

it("charges the configured day or independent package rate and enforces both time boundaries", async () => {
  expect(amount(defaults, 1)).toBe(3000);
  expect(amount({ ...defaults, daily: 3500 }, 2)).toBe(7000);
  expect(amount(defaults, 7)).toBe(15000);
  const start = new Date("2027-01-01T00:00:00Z");
  const end = new Date(+start + 86400000);
  const a = await db.localAd.create({ data: { author: "example", title: "Sample", detail: "test", phone: "test", image: "demo", days: 1, start, end, cost: 3000 } });
  const visible = (at: Date) => db.localAd.count({ where: { id: a.id, ...activeAds(at) } });
  try {
    expect(await visible(start)).toBe(0);
    await db.localAd.update({ where: { id: a.id }, data: { status: "live" } });
    expect(await visible(new Date(+start - 1))).toBe(0);
    expect(await visible(start)).toBe(1);
    expect(await visible(end)).toBe(0);
  } finally {
    await db.localAd.delete({ where: { id: a.id } });
  }
});

it("isolates quotes, messages and the previous provider's history when reassigning", async () => {
  const workers = await Promise.all(["one", "two"].map(owner => db.artisan.create({
    data: { name: owner, phone: owner, owner, areas: ["a"], trade: "t", bio: "", hours: "", photos: [] },
  })));
  const job = await db.localJob.create({ data: { customer: "buyer", trade: "t", area: "a", detail: "d",
    leads: { create: workers.map(w => ({ artisanId: w.id, recipient: w.owner!, price: 5000 })) },
  }, include: { leads: true } });
  try {
    const lead = job.leads.find(l => l.recipient === "one")!;
    await db.localMessage.create({ data: { leadId: lead.id, sender: "buyer", body: "private" } });
    expect(await getRoom(job.id, "outsider")).toBeNull();
    expect((await getRoom(job.id, "buyer"))?.leads).toHaveLength(2);
    const other = await getRoom(job.id, "two");
    expect(other?.leads).toHaveLength(1);
    expect(other?.leads[0]?.messages).toHaveLength(0);
    await db.artisan.update({ where: { id: lead.artisanId }, data: { owner: "replacement" } });
    expect(await getRoom(job.id, "replacement")).toBeNull();
    expect(await getRoom(job.id, "one")).toBeNull();
  } finally {
    await db.localJob.delete({ where: { id: job.id } });
    await db.artisan.deleteMany({ where: { id: { in: workers.map(w => w.id) } } });
  }
});
