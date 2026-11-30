// Vercel runs `vercel-build` instead of `build` when it exists (see docs/DEPLOYMENT.md).
// On every PRODUCTION deploy it: generates the Prisma client, applies the migrations, runs the idempotent seed,
// then builds the app. Preview deployments of other branches skip the database step.
// If DATABASE_URL is missing the database step is skipped with a warning (the site still builds, /api/health reports it).
// If it is set and the migration fails, the build fails on purpose so a broken database is never deployed.
import { spawnSync } from "node:child_process";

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
  console.warn("\n⚠ DATABASE_URL is not set: skipping migrations and seed. Set it in Vercel > Settings > Environment Variables and redeploy.");
} else {
  // Migrations need a direct (non-pooled) PostgreSQL connection.
  const direct = [process.env.DATABASE_URL_UNPOOLED, process.env.POSTGRES_URL_NON_POOLING, process.env.DATABASE_URL, process.env.POSTGRES_URL].find(isPlainPostgres);
  if (!direct) {
    console.error("\n✖ No direct PostgreSQL URL found. DATABASE_URL must start with postgres:// or postgresql:// (a prisma+postgres:// URL cannot run migrations).");
    process.exit(1);
  }
  run("prisma migrate deploy", ["prisma", "migrate", "deploy"], { DATABASE_URL: direct });
  run("seed (idempotent)", ["tsx", "prisma/seed.ts"], { DATABASE_URL: direct });
}

run("next build", ["next", "build"]);
