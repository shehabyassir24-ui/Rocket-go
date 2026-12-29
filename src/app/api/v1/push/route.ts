import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiError, apiOk, checkMutation, currentActor, mapThrown, readJson } from "@/server/api/http";
import { consumeRateLimit } from "@/lib/rate-limit";
import { checkDevice, getVapidKeys, removeSubscription, saveSubscription } from "@/server/push/service";

const endpoint = z.string().url().max(1000).refine((u) => u.startsWith("https://"), "https only");
const subscribeSchema = z.object({ endpoint, keys: z.object({ p256dh: z.string().min(16).max(200), auth: z.string().min(8).max(100) }).strict() }).strict();
const unsubscribeSchema = z.object({ endpoint }).strict();

/** GET /api/v1/push — the public key a browser needs to subscribe. */
export async function GET(): Promise<NextResponse> {
  try {
    const actor = await currentActor();
    if (!actor) return apiError(401, "UNAUTHENTICATED");
    return apiOk({ publicKey: (await getVapidKeys()).publicKey });
  } catch (error) {
    return mapThrown(error);
  }
}

/** POST /api/v1/push {endpoint, keys} — turn on phone notifications for this device. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const bad = checkMutation(request);
    if (bad) return bad;
    const actor = await currentActor();
    if (!actor) return apiError(401, "UNAUTHENTICATED");
    if (!(await consumeRateLimit(`push:${actor.id}`, 20, 3600))) return apiError(429, "RATE_LIMITED");
    const body = await readJson(request, subscribeSchema);
    if (!body.ok) return body.response;
    await saveSubscription(actor, body.data);
    return apiOk({ ok: true }, 201);
  } catch (error) {
    return mapThrown(error);
  }
}

/** DELETE /api/v1/push {endpoint} — turn them off for this device. */
export async function DELETE(request: NextRequest): Promise<NextResponse> {
  try {
    const bad = checkMutation(request);
    if (bad) return bad;
    const actor = await currentActor();
    if (!actor) return apiError(401, "UNAUTHENTICATED");
    const body = await readJson(request, unsubscribeSchema);
    if (!body.ok) return body.response;
    await removeSubscription(actor, body.data.endpoint);
    return apiOk({ ok: true });
  } catch (error) {
    return mapThrown(error);
  }
}

const deviceSchema = z.object({ endpoint, test: z.boolean() }).strict();

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  try {
    const bad = checkMutation(request);
    if (bad) return bad;
    const actor = await currentActor();
    if (!actor) return apiError(401, "UNAUTHENTICATED");
    const body = await readJson(request, deviceSchema);
    if (!body.ok) return body.response;
    if (body.data.test && !(await consumeRateLimit(`push-test:${actor.id}`, 5, 600))) return apiError(429, "RATE_LIMITED");
    return apiOk(await checkDevice(actor, body.data.endpoint, body.data.test));
  } catch (error) {
    return mapThrown(error);
  }
}
