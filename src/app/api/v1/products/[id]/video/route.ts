import { type NextRequest } from "next/server";
import { apiError, mapThrown } from "@/server/api/http";
import { serveProductVideo } from "@/server/uploads/video-response";

type Context = { params: Promise<{ id: string }> };
async function read(request: NextRequest, context: Context, head = false) {
  try {
    const { id } = await context.params;
    if (id.length > 64) return apiError(404, "NOT_FOUND");
    return await serveProductVideo(request, id, undefined, head);
  } catch (e) { return mapThrown(e); }
}
export async function GET(request: NextRequest, context: Context) { return read(request, context); }
export async function HEAD(request: NextRequest, context: Context) { return read(request, context, true); }
