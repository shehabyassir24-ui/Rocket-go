import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { initializeR2Budget, PostgresR2Budget, readR2Budget, R2BudgetError, R2_FREE_BUDGET } from "./r2-budget";
const account = "b".repeat(32);
const limits = { bytes: 100n, classA: 4, classB: 5 };
const budget = new PostgresR2Budget(db, account, limits);

describe("R2 safety budget with real PostgreSQL", () => {
  beforeEach(async () => { await db.r2BudgetLedger.deleteMany({ where: { accountId: account } }); });
  afterEach(async () => { await db.r2BudgetLedger.deleteMany({ where: { accountId: account } }); });

  it("fails closed without explicit initialization and never resets on repeat", async () => {
    await expect(budget.reserve("GET", 0)).rejects.toBeInstanceOf(R2BudgetError);
    expect(await initializeR2Budget(db, account)).toBe(true);
    await budget.reserve("PUT", 50);
    expect(await initializeR2Budget(db, account.toUpperCase())).toBe(false);
    expect(await readR2Budget(db, account)).toMatchObject({ reservedBytes: 50n, classA: 1, classB: 0 });
  });

  it("enforces storage and request caps independently, including attempted writes/deletes", async () => {
    await initializeR2Budget(db, account);
    await budget.reserve("PUT", 100);
    await expect(budget.reserve("PUT", 1)).rejects.toBeInstanceOf(R2BudgetError);
    await budget.reserve("DELETE", 0);
    // A delete does not refund any bytes.
    await expect(budget.reserve("PUT", 1)).rejects.toBeInstanceOf(R2BudgetError);
    await budget.reserve("DELETE", 0);
    await budget.reserve("DELETE", 0);
    await expect(budget.reserve("DELETE", 0)).rejects.toBeInstanceOf(R2BudgetError);
    for (let i=0; i<5; i++) await budget.reserve("GET", 0);
    await expect(budget.reserve("GET", 0)).rejects.toBeInstanceOf(R2BudgetError);
    expect(await readR2Budget(db, account)).toMatchObject({ reservedBytes: 100n, classA: 4, classB: 5 });
  });

  it("atomically reserves across concurrent server instances", async () => {
    await initializeR2Budget(db, account);
    const results = await Promise.allSettled(Array.from({length: 12}, () => new PostgresR2Budget(db, account, limits).reserve("PUT", 30)));
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(3);
    expect(results.filter(r => r.status === "rejected")).toHaveLength(9);
    expect(await readR2Budget(db, account)).toMatchObject({ reservedBytes: 90n, classA: 3 });
  });

  it("rolls operation counters over by database UTC month but retains lifetime bytes", async () => {
    await initializeR2Budget(db, account);
    await db.r2BudgetLedger.update({where: {accountId: account}, data: {month:"2000-01", reservedBytes:50n, classA:4, classB:5}});
    await budget.reserve("GET", 0);
    expect(await readR2Budget(db, account)).toMatchObject({ reservedBytes: 50n, classA: 0, classB: 1 });
  });

  it("fails closed on backwards clocks and refuses limits outside the safety envelope", async () => {
    await initializeR2Budget(db, account);
    await db.r2BudgetLedger.update({where: {accountId: account}, data: {month:"9999-12"}});
    await expect(budget.reserve("GET",0)).rejects.toBeInstanceOf(R2BudgetError);
    expect(() => new PostgresR2Budget(db, account, {...R2_FREE_BUDGET, bytes: R2_FREE_BUDGET.bytes+1n})).toThrow("Invalid R2 safety limits");
  });
});
