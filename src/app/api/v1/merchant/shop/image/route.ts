import { NextResponse, type NextRequest } from "next/server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { MAX_RECEIPT_BYTES } from "@/lib/uploads/image-sniff";
import { apiError, apiOk, checkOrigin, currentActor, mapThrown } from "@/server/api/http";
import { readOwnShopImage, uploadOwnShopImage } from "@/server/merchants/service";

const STATUS = { INVALID_FILE: 415, FILE_TOO_LARGE: 413, NO_SHOP: 404, LOCKED: 409 } as const;

/** GET /api/v1/merchant/shop/image — the signed-in merchant's own shop picture (any status). Private, not cached. */
export async function GET(): Promise<NextResponse> {
  try {
    const actor = await currentActor();
    if (!actor) return apiError(401, "UNAUTHENTICATED");
    const image = await readOwnShopImage(actor);
    if (!image) return apiError(404, "NOT_FOUND");
    return new NextResponse(Buffer.from(image.bytes), {
      headers: { "Content-Type": image.contentType, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return mapThrown(error);
  }
}

/** POST /api/v1/merchant/shop/image — multipart/form-data, one image field "file" (JPEG/PNG/WebP, max 5 MB). Shop owner only. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const bad = checkOrigin(request);
    if (bad) return bad;
    const actor = await currentActor();
    if (!actor) return apiError(401, "UNAUTHENTICATED");
    if (Number(request.headers.get("content-length") ?? "0") > MAX_RECEIPT_BYTES + 64 * 1024) return apiError(413, "FILE_TOO_LARGE");
    if (!(await consumeRateLimit(`shop:image:${actor.id}`, 30, 3600))) return apiError(429, "RATE_LIMITED");
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) return apiError(422, "VALIDATION_FAILED", "file");
    const result = await uploadOwnShopImage(actor, new Uint8Array(await file.arrayBuffer()));
    if (!result.ok) return apiError(STATUS[result.error], result.error);
    return apiOk({ ok: true }, 201);
  } catch (error) {
    return mapThrown(error);
  }
}
