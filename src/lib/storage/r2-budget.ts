import type { PrismaClient } from "@prisma/client";

/** Conservative decimal-byte limit and monthly UTC request limits, below R2's Standard free allowance. */
export const R2_FREE_BUDGET = { bytes: 8_000_000_000n, classA: 800_000, classB: 8_000_000 } as const;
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

type Client = Pick<PrismaClient, "$executeRaw" | "$queryRaw">;
const validateAccount = (accountId: string) => {
  if (!/^[a-f0-9]{32}$/i.test(accountId)) throw new Error("Invalid R2 account identifier");
  return accountId.toLowerCase();
};

/**
 * The initialization must be performed only against an empty dedicated account
 * after verifying the provider dashboard. It never resets existing counters.
 */
export async function initializeR2Budget(db: Client, accountId: string): Promise<boolean> {
  return (await db.$executeRaw`
    INSERT INTO "R2BudgetLedger" ("accountId", "month")
    VALUES (${validateAccount(accountId)}, to_char(timezone('UTC', now()), 'YYYY-MM'))
    ON CONFLICT ("accountId") DO NOTHING
  `) === 1;
}

export async function readR2Budget(db: Client, accountId: string) {
  const [row] = await db.$queryRaw<{ month: string; reservedBytes: bigint; classA: number; classB: number }[]>`
    SELECT to_char(timezone('UTC', now()), 'YYYY-MM') AS month,
           "reservedBytes",
           CASE WHEN "month" = to_char(timezone('UTC', now()), 'YYYY-MM') THEN "classA" ELSE 0 END AS "classA",
           CASE WHEN "month" = to_char(timezone('UTC', now()), 'YYYY-MM') THEN "classB" ELSE 0 END AS "classB"
    FROM "R2BudgetLedger" WHERE "accountId" = ${validateAccount(accountId)}
  `;
  return row ? { ...row, limits: R2_FREE_BUDGET } : null;
}

/**
 * Reserve BEFORE any outgoing request, including failed/missing requests and
 * operations from the migration CLI. No refunds for uncertain writes or deletes:
 * lifetime reserved bytes conservatively overcount current live storage.
 * One conditional SQL update is atomic across instances and uses DB UTC time.
 * Never create/reset a ledger implicitly, or proceed on DB connectivity errors.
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
    // A missing row or a backwards month (stale database clock) is fail-closed.
    const changed = await this.db.$executeRaw`
      UPDATE "R2BudgetLedger"
      SET "reservedBytes" = "reservedBytes" + ${addBytes},
          "classA" = (CASE WHEN "month" = to_char(timezone('UTC', now()), 'YYYY-MM') THEN "classA" ELSE 0 END) + ${a}::integer,
          "classB" = (CASE WHEN "month" = to_char(timezone('UTC', now()), 'YYYY-MM') THEN "classB" ELSE 0 END) + ${b}::integer,
          "month" = to_char(timezone('UTC', now()), 'YYYY-MM')
      WHERE "accountId" = ${this.accountId}
        AND "month" <= to_char(timezone('UTC', now()), 'YYYY-MM')
        AND "reservedBytes" + ${addBytes} <= ${this.limits.bytes}
        AND (CASE WHEN "month" = to_char(timezone('UTC', now()), 'YYYY-MM') THEN "classA" ELSE 0 END) + ${a}::integer <= ${this.limits.classA}::integer
        AND (CASE WHEN "month" = to_char(timezone('UTC', now()), 'YYYY-MM') THEN "classB" ELSE 0 END) + ${b}::integer <= ${this.limits.classB}::integer
    `;
    if (changed !== 1) throw new R2BudgetError();
  }
}
