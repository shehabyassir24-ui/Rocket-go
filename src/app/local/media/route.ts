import { resizePublicImage } from "@/server/uploads/public-image";
import { db } from "@/lib/db";
import { activeAds } from "@/features/local/data";
import { getCurrentSession } from "@/server/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const id = params.get("id");
  const missing = () => new Response(null, { status: 404 });
  if (!id) return missing();
  const rawW = params.get("w");
  if (rawW !== null) {
    const w = Number(rawW);
    if (!["320", "640", "960"].includes(rawW)) return new Response(null, { status: 400 });
    // Only live public ad pictures may use this derivative/cache endpoint, never receipts or owner-only files.
    const now = new Date();
    const ad = await db.localAd.findFirst({ where: { image: id, ...activeAds(now) }, select: { end: true } });
    if (!ad?.end) return missing();
    const maxAge = Math.max(0, Math.min(86400, Math.floor((ad.end.getTime() - now.getTime()) / 1000)));
    const etag = `"ad-${id}-w${w}-r1"`;
    const headers = { "Content-Type": "image/webp", "Cache-Control": `public, max-age=${maxAge}, s-maxage=${Math.min(maxAge,3600)}`, ETag: etag, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" };
    if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
    const file = await db.localMedia.findUnique({ where: { id } });
    if (!file) return missing();
    try {
      const image = await resizePublicImage(new Uint8Array(file.data), w);
      return new Response(new Uint8Array(image), { headers });
    } catch { return missing(); }
  }
  const session = await getCurrentSession();
  if (!session || !hasPermission(session.user, "settings.manage")) {
    const author = session?.user.id;
    const ad = await db.localAd.findFirst({
      where: {
        OR: [
          { image: id, ...activeAds() },
          ...(author
            ? [
                { author, image: id },
                { author, receipt: id },
              ]
            : []),
        ],
      },
      select: { id: true },
    });
    if (!ad && !(await db.artisan.findFirst({ where: { active: true, photos: { has: id } }, select: { id: true } }))) return missing();
  }
  const file = await db.localMedia.findUnique({ where: { id } });
  return file
    ? new Response(new Uint8Array(file.data), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store" } })
    : missing();
}
