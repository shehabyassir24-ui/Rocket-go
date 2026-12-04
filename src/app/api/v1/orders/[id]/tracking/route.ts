import type { NextRequest, NextResponse } from "next/server";
import { apiError, apiOk, currentActor, mapThrown } from "@/server/api/http";
import { getTracking } from "@/server/tracking/service";

/** GET /api/v1/orders/{id}/tracking — live driver position (while on the way), the shop and the destination, for the map. */
export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  try {
    const actor = await currentActor();
    if (!actor) return apiError(401, "UNAUTHENTICATED");
    const { id } = await context.params;
    return apiOk(await getTracking(actor, id.slice(0, 64)));
  } catch (error) {
    return mapThrown(error);
  }
}
