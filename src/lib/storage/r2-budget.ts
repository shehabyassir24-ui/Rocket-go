import type { PrismaClient } from "@prisma/client";

/** Decimal bytes and rolling request reservations below the Standard free allowance. */
export const R2_FREE_BUDGET = { bytes: 8_000_000_000n, classA: 800_000, classB: 8_000_000 } as const;
// R2 billing periods may begin on an account-specific date; a calendar-month
// reset could permit two full quotas inside one provider billing period.
// 35 UTC dates cover any normal monthly period plus boundary/in-flight buffer.
export const R2_BUDGET_WINDOW_DAYS = 35;
export type BudgetLimits = { bytes: bigint; classA: number; classB: number };
export type R2Operation = "PUT" | "GET" | "DELETE";
export interface R2Budget {
  reserve(operation: R2Operation, bytes: number): Promise<void>;
}

export class R2BudgetError extends Error {
  constructor() {
    super("R2 safety budget exhausted or not initialized");
    this.name = "R2BudgetError";
  }
}

type Client = Pick<PrismaClient, "$executeRaw" | "$queryRaw" | "$transaction">;
const validateAccount = (accountId: string) => {
  if (!/^[a-f0-9]{32}$/i.test(accountId)) throw new Error("Invalid R2 account identifier");
  return accountId.toLowerCase();
};

/** Only for an empty dedicated account with zero provider usage; never resets counters. */
export async function initializeR2Budget(db: Client, accountId: string): Promise<boolean> {
  return (await db.$executeRaw`
    INSERT INTO "R2BudgetLedger" ("accountId", "lastDay")
    VALUES (${validateAccount(accountId)}, to_char(timezone('UTC', clock_timestamp()), 'YYYY-MM-DD'))
    ON CONFLICT ("accountId") DO NOTHING
  `) === 1;
}

export async function readR2Budget(db: Client, accountId: string) {
  const [row] = await db.$queryRaw<{ windowStart: string; today: string; reservedBytes: bigint; classA: bigint; classB: bigint; lastDay: string }[]>`
    WITH dates AS (
      SELECT to_char(timezone('UTC', now()), 'YYYY-MM-DD') AS today,
             to_char(timezone('UTC', now())::date - ${R2_BUDGET_WINDOW_DAYS - 1}::integer, 'YYYY-MM-DD') as "windowStart"
    )
    SELECT dates.today, dates."windowStart", l."lastDay", l."reservedBytes",
           COALESCE(SUM(d."classA"), 0) AS "classA", COALESCE(SUM(d."classB"), 0) AS "classB"
    FROM "R2BudgetLedger" l CROSS JOIN dates
    LEFT JOIN "R2BudgetDay" d ON d."accountId" = l."accountId" AND d."day" >= dates."windowStart"
    WHERE l."accountId" = ${validateAccount(accountId)}
    GROUP BY dates.today, dates."windowStart", l."lastDay", l."reservedBytes"
  `;
  if (!row) return null;
  return { ...row, classA: Number(row.classA), classB: Number(row.classB), clockValid: row.lastDay <= row.today, limits: R2_FREE_BUDGET };
}

/**
 * Reserve before every remote request, including failed/missing calls and
 * migration CLI operations. No refunds for uncertain writes or deletes.
 * Serialize short transactions on the account row; the subsequent statements
 * use READ COMMITTED snapshots after obtaining the lock. No R2 I/O in the lock.
 */
export class PostgresR2Budget implements R2Budget {
  private readonly accountId: string;
  constructor(private readonly db: Client, accountId: string, private readonly limits: BudgetLimits = R2_FREE_BUDGET) {
    this.accountId = validateAccount(accountId);
    if (limits.bytes < 0n || limits.bytes > R2_FREE_BUDGET.bytes ||
        !Number.isSafeInteger(limits.classA) || limits.classA < 0 || limits.classA > R2_FREE_BUDGET.classA ||
        !Number.isSafeInteger(limits.classB) || limits.classB < 0 || limits.classB > R2_FREE_BUDGET.classB) {
      throw new Error("Invalid R2 safety limits");
    }
  }
  async reserve(operation: R2Operation, bytes: number) {
    if (!Number.isSafeInteger(bytes) || bytes < 0 || (operation !== "PUT" && bytes !== 0) || !["PUT", "GET", "DELETE"].includes(operation)) throw new Error("Invalid R2 reservation");
    const addBytes = BigInt(bytes);
    const a = operation === "GET" ? 0 : 1; // count DELETE conservatively even if free
    const b = operation === "GET" ? 1 : 0;
    await this.db.$transaction(async tx => {
      const [ledger] = await tx.$queryRaw<{ reservedBytes: bigint; lastDay: string }[]>`
        SELECT "reservedBytes", "lastDay" FROM "R2BudgetLedger" WHERE "accountId" = ${this.accountId} FOR UPDATE
      `;
      if (!ledger || ledger.reservedBytes + addBytes > this.limits.bytes) throw new R2BudgetError();
      const [dates] = await tx.$queryRaw<{ today: string; cutoff: string }[]>`
        WITH utc AS (SELECT timezone('UTC', clock_timestamp())::date AS day)
        SELECT to_char(day,'YYYY-MM-DD') AS today, to_char(day - ${R2_BUDGET_WINDOW_DAYS - 1}::integer,'YYYY-MM-DD') AS cutoff FROM utc
      `;
      if (!dates || ledger.lastDay > dates.today) throw new R2BudgetError();
      const [usage] = await tx.$queryRaw<{ classA: bigint; classB: bigint }[]>`
        SELECT COALESCE(SUM("classA"),0) AS "classA", COALESCE(SUM("classB"),0) AS "classB"
        FROM "R2BudgetDay" WHERE "accountId" = ${this.accountId} AND "day" >= ${dates.cutoff}
      `;
      if (!usage || usage.classA + BigInt(a) > BigInt(this.limits.classA) || usage.classB + BigInt(b) > BigInt(this.limits.classB)) throw new R2BudgetError();
      await tx.$executeRaw`
        INSERT INTO "R2BudgetDay" ("accountId", "day", "classA", "classB")
        VALUES (${this.accountId}, ${dates.today}, ${a}::integer, ${b}::integer)
        ON CONFLICT ("accountId", "day") DO UPDATE SET
          "classA" = "R2BudgetDay"."classA" + EXCLUDED."classA",
          "classB" = "R2BudgetDay"."classB" + EXCLUDED."classB"
      `;
      if (addBytes > 0n || ledger.lastDay !== dates.today) {
        await tx.$executeRaw`
          UPDATE "R2BudgetLedger" SET "reservedBytes" = "reservedBytes" + ${addBytes}, "lastDay" = ${dates.today}
          WHERE "accountId" = ${this.accountId}
        `;
      }
    }, { isolationLevel: "ReadCommitted", maxWait: 5_000, timeout: 10_000 });
  }
}
