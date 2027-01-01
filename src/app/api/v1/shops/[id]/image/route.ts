import { parseCatalogImageRequest, catalogCacheControl } from "@/lib/images/catalog";
import { NextResponse, type NextRequest } from "next/server";
import { apiError, mapThrown } from "@/server/api/http";
import { readShopImage } from "@/server/merchants/admin-shops";

/** GET /api/v1/shops/{id}/image — the picture of an approved shop (public). 404 otherwise. */
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  try {
    const { id } = await context.params;
    const variant = parseCatalogImageRequest("shop", request.nextUrl.searchParams);
    if (!variant) return apiError(400, "VALIDATION_FAILED");
    const image = await readShopImage(id, request.headers.get("if-none-match"), variant);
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
