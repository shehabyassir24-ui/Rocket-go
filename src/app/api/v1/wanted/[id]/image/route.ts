import { NextResponse, type NextRequest } from "next/server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { MAX_RECEIPT_BYTES } from "@/lib/uploads/image-sniff";
import { apiError, apiOk, checkOrigin, currentActor, mapThrown } from "@/server/api/http";
import { readWantedImage, setWantedImage } from "@/server/wanted/service";

const STATUS = { INVALID_FILE: 415, FILE_TOO_LARGE: 413, NOT_OPEN: 409 } as const;

/** GET /api/v1/wanted/{id}/image — the photo of a request on the Wanted list (public), or of one you own or offered on. */
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  try {
    const { id } = await context.params;
    const image = await readWantedImage(await currentActor(), id, request.headers.get("if-none-match"));
    if (!image) return apiError(404, "NOT_FOUND");
    const headers = {
      "Content-Type": image.contentType,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, max-age=60",
      ETag: image.etag,
    };
    if (!image.bytes) return new NextResponse(null, { status: 304, headers });
    return new NextResponse(Buffer.from(image.bytes), { headers });
  } catch (error) {
    return mapThrown(error);
  }
}

/** POST /api/v1/wanted/{id}/image — multipart "file" (JPEG/PNG/WebP, max 5 MB). The customer who posted the request only. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  try {
    const bad = checkOrigin(request);
    if (bad) return bad;
    const actor = await currentActor();
    if (!actor) return apiError(401, "UNAUTHENTICATED");
    if (Number(request.headers.get("content-length") ?? "0") > MAX_RECEIPT_BYTES + 64 * 1024) return apiError(413, "FILE_TOO_LARGE");
    if (!(await consumeRateLimit(`wanted:image:${actor.id}`, 30, 3600))) return apiError(429, "RATE_LIMITED");
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) return apiError(422, "VALIDATION_FAILED", "file");
    const { id } = await context.params;
    const result = await setWantedImage(actor, id, new Uint8Array(await file.arrayBuffer()));
    if (!result.ok) return apiError(STATUS[result.error as keyof typeof STATUS] ?? 422, result.error);
    return apiOk({ ok: true }, 201);
  } catch (error) {
    return mapThrown(error);
  }
}
