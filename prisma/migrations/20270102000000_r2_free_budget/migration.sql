CREATE TABLE "R2BudgetLedger" (
    "accountId" TEXT NOT NULL,
    "lastDay" TEXT NOT NULL,
    "reservedBytes" BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT "R2BudgetLedger_pkey" PRIMARY KEY ("accountId"),
    CONSTRAINT "R2BudgetLedger_nonnegative" CHECK ("reservedBytes" >= 0)
);

CREATE TABLE "R2BudgetDay" (
    "accountId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "classA" INTEGER NOT NULL DEFAULT 0,
    "classB" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "R2BudgetDay_pkey" PRIMARY KEY ("accountId", "day"),
    CONSTRAINT "R2BudgetDay_nonnegative" CHECK ("classA" >= 0 AND "classB" >= 0)
);

ALTER TABLE "R2BudgetDay" ADD CONSTRAINT "R2BudgetDay_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "R2BudgetLedger"("accountId") ON DELETE RESTRICT ON UPDATE CASCADE;
