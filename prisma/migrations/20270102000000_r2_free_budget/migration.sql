CREATE TABLE "R2BudgetLedger" (
    "accountId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "reservedBytes" BIGINT NOT NULL DEFAULT 0,
    "classA" INTEGER NOT NULL DEFAULT 0,
    "classB" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "R2BudgetLedger_pkey" PRIMARY KEY ("accountId"),
    CONSTRAINT "R2BudgetLedger_nonnegative" CHECK ("reservedBytes" >= 0 AND "classA" >= 0 AND "classB" >= 0)
);
