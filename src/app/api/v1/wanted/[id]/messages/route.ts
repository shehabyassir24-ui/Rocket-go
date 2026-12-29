import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiError, apiOk, checkMutation, currentActor, mapThrown, readJson, statusForCode } from "@/server/api/http";
import { getThread, MAX_MESSAGE, sendMessage } from "@/server/chat/direct";

const sendSchema = z.object({ body: z.string().min(1).max(MAX_MESSAGE) }).strict();

/** GET /api/v1/wanted/{id}/messages — the customer↔shop chat of one private request (marks the other side's messages read). */
export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  try {
    const actor = await currentActor();
    if (!actor) return apiError(401, "UNAUTHENTICATED");
    const { id } = await context.params;
    return apiOk(await getThread(actor, id.slice(0, 64)));
  } catch (error) {
    return mapThrown(error);
  }
}

/** POST /api/v1/wanted/{id}/messages {body} — send a message to the other side. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  try {
    const bad = checkMutation(request);
    if (bad) return bad;
    const actor = await currentActor();
    if (!actor) return apiError(401, "UNAUTHENTICATED");
    const body = await readJson(request, sendSchema);
    if (!body.ok) return body.response;
    const { id } = await context.params;
    const result = await sendMessage(actor, id.slice(0, 64), body.data.body);
    if (!result.ok) return apiError(result.error === "RATE_LIMITED" ? 429 : statusForCode(result.error), result.error);
    return apiOk({ ok: true }, 201);
  } catch (error) {
    return mapThrown(error);
  }
}
