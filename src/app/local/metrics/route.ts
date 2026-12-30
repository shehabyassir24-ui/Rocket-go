import { db } from "@/lib/db";
import { activeAds } from "@/features/local/data";
import { consumeRateLimit } from "@/lib/rate-limit";
import { checkOrigin } from "@/server/api/http";
import type { NextRequest } from "next/server";
export async function POST(req: NextRequest) {
  const bad = checkOrigin(req);
  if (bad) return bad;
  const id = req.nextUrl.searchParams.get("id"),
    kind = req.nextUrl.searchParams.get("kind");
  if (!id || !/^c[a-z0-9]{20,36}$/.test(id) || !kind || !["views", "calls", "clicks"].includes(kind))
    return new Response(null, { status: 400 });
  if (await consumeRateLimit("ad-hit:" + id + ":" + kind, 300, 60))
    await db.localAd.updateMany({ where: { id, ...activeAds() }, data: { [kind]: { increment: 1 } } });
  return new Response(null, { status: 204 });
}
