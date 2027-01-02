// Vercel runs `vercel-build` instead of `build` when it exists (see docs/DEPLOYMENT.md).
// On every PRODUCTION deploy it: generates the Prisma client, applies the migrations, runs the idempotent seed,
// then builds the app. Preview deployments of other branches skip the database step.
// Production fails closed if DATABASE_URL is absent, so a broken release cannot replace a healthy deployment.
// If it is set and the migration fails, the build fails on purpose so a broken database is never deployed.
import { spawnSync } from "node:child_process";
import { r2CutoverSteps } from "./ops/r2-cutover.mjs";

const isWindows = process.platform === "win32";

function run(label, args, extraEnv = {}) {
  console.log(`\n▶ ${label}`);
  const result = spawnSync(isWindows ? "npx.cmd" : "npx", args, { stdio: "inherit", env: { ...process.env, ...extraEnv } });
  if (result.status !== 0) {
    console.error(`\n✖ ${label} failed (exit ${result.status ?? "signal"}).`);
    process.exit(result.status ?? 1);
  }
}

const isPlainPostgres = (url) => typeof url === "string" && /^postgres(ql)?:\/\//i.test(url);

run("prisma generate", ["prisma", "generate"]);

const vercelEnv = process.env.VERCEL_ENV; // "production" | "preview" | "development" | undefined (not on Vercel)
if (vercelEnv !== "production") {
  console.log(`\n• Database step skipped (VERCEL_ENV=${vercelEnv ?? "not set"}: only production deploys migrate the database).`);
} else if (!process.env.DATABASE_URL) {
  console.error("\n✖ Production DATABASE_URL is missing. Configure it in Vercel and redeploy.");
  process.exit(1);
} else {
  // Migrations need a direct (non-pooled) PostgreSQL connection.
  const direct = [process.env.DATABASE_URL_UNPOOLED, process.env.POSTGRES_URL_NON_POOLING, process.env.DATABASE_URL, process.env.POSTGRES_URL].find(isPlainPostgres);
  if (!direct) {
    console.error("\n✖ No direct PostgreSQL URL found. DATABASE_URL must start with postgres:// or postgresql:// (a prisma+postgres:// URL cannot run migrations).");
    process.exit(1);
  }
  run("prisma migrate deploy", ["prisma", "migrate", "deploy"], { DATABASE_URL: direct });
  run("seed (idempotent)", ["tsx", "prisma/seed.ts"], { DATABASE_URL: direct });
  // Explicit, guarded, copy-only preflight. Failed checks stop the new deployment; no source files removed.
  for (const step of r2CutoverSteps(process.env)) {
    run(`R2 ${step[0]}`, ["tsx", "scripts/migrate-storage.ts", ...step], { DATABASE_URL: direct });
  }
}

run("next build", ["next", "build"]);
