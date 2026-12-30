import "server-only";
import { db } from "@/lib/db";
import type { Artisan, LocalAd } from "@prisma/client";
export const defaults = {
  id: "main",
  daily: 3000,
  packages: [7500, 15000, 25000, 40000],
  plans: [7500, 15000, 25000],
  trades:
    "سباكة،كهرباء،نجارة،حدادة،نقاشة ومحارة،تكييف وتبريد،أجهزة منزلية،موبايلات وكمبيوتر،سيارات،تنظيف،نقل أثاث،كاميرات،دش وإنترنت،خياطة،تصوير ومناسبات،دروس خصوصية،طباعة وتصميم".split(
      "،",
    ),
};
export const tiers = ["مجانية", "أساسية", "مميزة", "احترافية"];
export const periods = [3, 7, 15, 30];
export async function config() {
  const row = await db.localConfig.findUnique({ where: { id: "main" } });
  return row ? { ...row, packages: row.packages as number[], plans: row.plans as number[] } : defaults;
}
export function amount(c: typeof defaults, days: number) {
  const i = periods.indexOf(days);
  return i < 0 ? days * c.daily : c.packages[i]!;
}
export const media = (id: string) => "/local/media?id=" + encodeURIComponent(id);
export const activeAds = (now = new Date()) => ({ status: "live", start: { lte: now }, end: { gt: now } });
export function level(a: Artisan) {
  return a.until && a.until > new Date() ? a.plan : 0;
}
export function adState(a: LocalAd) {
  return a.status === "live"
    ? a.end && a.end <= new Date()
      ? "انتهى"
      : a.start > new Date()
        ? "مجدول"
        : "منشور"
    : a.status === "draft"
      ? "بانتظار الدفع"
      : a.status === "pending"
        ? "قيد المراجعة"
        : a.status === "rejected"
          ? "مرفوض"
          : "متوقف";
}
export const status: Record<string, string> = { open: "بانتظار الاختيار", booked: "تم الاتفاق", done: "مكتمل", cancelled: "ملغي" };
export function directory(q = "") {
  const term = q.trim().slice(0, 60);
  const aliases: Record<string, string> = {
    سباك: "سباكة",
    كهربائي: "كهرباء",
    كهربائى: "كهرباء",
    نجار: "نجارة",
    نقاش: "نقاشة",
    ميكانيكي: "سيارات",
  };
  return db.artisan
    .findMany({
      where: {
        active: true,
        ...(term
          ? {
              OR: [
                { name: { contains: term, mode: "insensitive" } },
                { trade: { contains: aliases[term] ?? term } },
                { bio: { contains: term } },
                { areas: { has: term } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
    })
    .then((rows) => rows.sort((a, b) => Number(level(b) >= 2) - Number(level(a) >= 2)));
}
export function leadScope(uid: string) {
  return { recipient: uid, artisan: { owner: uid, active: true } };
}
export async function getRoom(id: string, uid: string) {
  const job = await db.localJob.findFirst({ where: { id, OR: [{ customer: uid }, { leads: { some: leadScope(uid) } }] } });
  if (!job) return null;
  const customer = job.customer === uid;
  const leads = await db.localLead.findMany({
    where: { jobId: id, ...(customer ? { price: { not: null } } : leadScope(uid)) },
    include: { artisan: true, messages: { orderBy: { createdAt: "asc" } } },
  });
  return { job, customer, leads };
}
export async function ratings() {
  const rows = await db.localLead.findMany({
    where: { job: { stars: { not: null } } },
    select: { id: true, artisanId: true, job: { select: { stars: true, winner: true, review: true } } },
  });
  const map = new Map<string, { stars: number; review: string | null }[]>();
  for (const r of rows)
    if (r.job.winner === r.id && r.job.stars)
      map.set(r.artisanId, [...(map.get(r.artisanId) ?? []), { stars: r.job.stars, review: r.job.review }]);
  return map;
}
export class LocalError extends Error {}
export function ensure(ok: unknown, msg = "راجع البيانات وحاول تاني."): asserts ok {
  if (!ok) throw new LocalError(msg);
}
