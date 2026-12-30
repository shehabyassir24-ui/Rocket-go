import { db } from "@/lib/db";
import { activeAds } from "@/features/local/data";
import { getCurrentSession } from "@/server/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  const missing = () => new Response(null, { status: 404 });
  if (!id) return missing();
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
