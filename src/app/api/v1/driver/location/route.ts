import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { consumeRateLimit } from "@/lib/rate-limit";
import { apiError, apiOk, checkMutation, currentActor, mapThrown, readJson } from "@/server/api/http";
import { driverIsCarrying, shareLocation } from "@/server/tracking/service";

const schema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracyM: z.number().min(0).max(100_000).nullable().optional() }).strict();

/** POST /api/v1/driver/location {lat,lng,accuracyM} — the driver's phone reports its position while carrying an order. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const bad = checkMutation(request);
    if (bad) return bad;
    const actor = await currentActor();
    if (!actor) return apiError(401, "UNAUTHENTICATED");
    if (actor.role !== "DRIVER") return apiError(403, "FORBIDDEN");
    const body = await readJson(request, schema);
    if (!body.ok) return body.response;
    if (!(await consumeRateLimit(`driver:location:${actor.id}`, 30, 60))) return apiError(429, "RATE_LIMITED");
    const result = await shareLocation(actor, body.data);
    if (!result.ok) return apiError(422, result.error);
    return apiOk(result);
  } catch (error) {
    return mapThrown(error);
  }
}


/** Poll assignment state without requesting GPS or disclosing any location. */
export async function GET(): Promise<NextResponse> {
  try {
    const actor = await currentActor();
    if (!actor) return apiError(401, "UNAUTHENTICATED");
    if (actor.role !== "DRIVER") return apiError(403, "FORBIDDEN");
    return apiOk({ carrying: await driverIsCarrying(actor.id) });
  } catch (error) { return mapThrown(error); }
}
