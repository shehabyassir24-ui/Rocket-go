import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * GET /api/health — is this deployment configured? Answers only a category (never a name, value or secret):
 *   200 {ok:true}  ·  503 {ok:false, problem:"ENV" | "DATABASE" | "MIGRATIONS"}.
 * The exact cause is written to the server log (Vercel > Logs), where only the owner can read it.
 */
export async function GET(): Promise<NextResponse> {
  const headers = { "Cache-Control": "no-store" };
  try {
    getEnv();
  } catch (error) {
    console.error("health: environment check failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, problem: "ENV" }, { status: 503, headers });
  }
  const dbStart = performance.now();
  try {
    // Resolve a required application table and detect unfinished/failed migrations without returning row data.
    const [status] = await db.$queryRaw<{ incomplete: boolean; schemaPresent: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM "BusinessType" LIMIT 1) AS "schemaPresent",
             EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE finished_at IS NULL AND rolled_back_at IS NULL) AS incomplete
    `;
    if (status?.incomplete) return NextResponse.json({ ok: false, problem: "MIGRATIONS" }, { status: 503, headers });
  } catch (error) {
    const code = (error as { code?: string; meta?: { code?: string } })?.meta?.code;
    const missing = code === "42P01";
    console.error("health: database or schema check failed", missing ? "missing table" : "database unavailable");
    return NextResponse.json({ ok: false, problem: missing ? "MIGRATIONS" : "DATABASE" }, { status: 503, headers });
  }
  return NextResponse.json({ ok: true }, { headers: { ...headers, "Server-Timing": `db;dur=${Math.round(performance.now() - dbStart)}` } });
}
