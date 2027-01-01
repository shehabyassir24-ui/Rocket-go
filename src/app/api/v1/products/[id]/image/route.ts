import { parseCatalogImageRequest, catalogCacheControl } from "@/lib/images/catalog";
import { NextResponse, type NextRequest } from "next/server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { MAX_RECEIPT_BYTES } from "@/lib/uploads/image-sniff";
import { apiError, apiOk, checkOrigin, currentActor, mapThrown } from "@/server/api/http";
import { readProductImage, uploadProductImage } from "@/server/catalog/product-images";

const STATUS = { INVALID_FILE: 415, FILE_TOO_LARGE: 413 } as const;

/** GET /api/v1/products/{id}/image — the picture of a product shoppers can see (public). 404 otherwise. */
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  try {
    const { id } = await context.params;
    const variant = parseCatalogImageRequest("product", request.nextUrl.searchParams);
    if (!variant) return apiError(400, "VALIDATION_FAILED");
    const image = await readProductImage(id, request.headers.get("if-none-match"), variant);
    if (!image) return apiError(404, "NOT_FOUND");
    // Browsers keep the picture and re-check it cheaply (ETag); a changed picture has a new ETag right away.
    const headers = {
      "Content-Type": image.contentType,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": catalogCacheControl(variant),
      ETag: image.etag,
    };
    if (!image.bytes) return new NextResponse(null, { status: 304, headers });
    return new NextResponse(Buffer.from(image.bytes), { headers });
  } catch (error) {
    return mapThrown(error);
  }
}

/** POST /api/v1/products/{id}/image — multipart/form-data with one image field "file" (JPEG/PNG/WebP, max 5 MB). Shop owner of that product only. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  try {
    const bad = checkOrigin(request);
    if (bad) return bad;
    const actor = await currentActor();
    if (!actor) return apiError(401, "UNAUTHENTICATED");
    if (Number(request.headers.get("content-length") ?? "0") > MAX_RECEIPT_BYTES + 64 * 1024) return apiError(413, "FILE_TOO_LARGE");
    if (!(await consumeRateLimit(`product:image:${actor.id}`, 60, 3600))) return apiError(429, "RATE_LIMITED");
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) return apiError(422, "VALIDATION_FAILED", "file");
    const { id } = await context.params;
    const result = await uploadProductImage(actor, id, new Uint8Array(await file.arrayBuffer()));
    if (!result.ok) return apiError(STATUS[result.error], result.error);
    return apiOk({ ok: true }, 201);
  } catch (error) {
    return mapThrown(error);
  }
}
