import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { initializeR2Budget, PostgresR2Budget, readR2Budget, R2BudgetError, R2_FREE_BUDGET } from "./r2-budget";
const account = "b".repeat(32);
const limits = { bytes: 100n, classA: 4, classB: 5 };
const budget = new PostgresR2Budget(db, account, limits);

describe("R2 safety budget with real PostgreSQL", () => {
  const cleanup = async () => { await db.r2BudgetDay.deleteMany({where:{accountId:account}}); await db.r2BudgetLedger.deleteMany({where:{accountId:account}}); };
  beforeEach(cleanup);
  afterEach(cleanup);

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

  it("expires only attempts older than 35 UTC days and retains lifetime bytes", async () => {
    await initializeR2Budget(db, account);
    const [dates] = await db.$queryRaw<{recent: string; old:string}[]>`SELECT to_char(timezone('UTC',now())::date - 31,'YYYY-MM-DD') AS recent, to_char(timezone('UTC',now())::date - 35,'YYYY-MM-DD') AS old`;
    await db.r2BudgetLedger.update({where:{accountId:account},data:{reservedBytes:50n}});
    await db.r2BudgetDay.createMany({data:[{accountId:account,day:dates!.recent,classA:3,classB:4},{accountId:account,day:dates!.old,classA:4,classB:5}]});
    await budget.reserve("GET", 0);
    await expect(budget.reserve("GET",0)).rejects.toBeInstanceOf(R2BudgetError);
    expect(await readR2Budget(db, account)).toMatchObject({ reservedBytes: 50n, classA: 3, classB: 5 });
  });

  it("fails closed on backwards clocks and refuses limits outside the safety envelope", async () => {
    await initializeR2Budget(db, account);
    await db.r2BudgetLedger.update({where: {accountId: account}, data: {lastDay:"9999-12-31"}});
    await expect(budget.reserve("GET",0)).rejects.toBeInstanceOf(R2BudgetError);
    expect(() => new PostgresR2Budget(db, account, {...R2_FREE_BUDGET, bytes: R2_FREE_BUDGET.bytes+1n})).toThrow("Invalid R2 safety limits");
  });
});
