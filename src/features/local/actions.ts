"use server";
import { db } from "@/lib/db";
import { notifyInTx } from "@/server/notifications/service";
import { requireUser, requirePermission } from "@/server/auth/guards";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { writeAudit } from "@/lib/audit";
import { consumeRateLimit } from "@/lib/rate-limit";
import { parseCairoLocal } from "@/lib/cairo-time";
import { normalizeEgyptPhone, toLatinDigits } from "@/lib/auth/phone";
import { durations } from "./ad-pricing";
import { config, amount, ensure, LocalError, leadScope, periods } from "./data";
import sharp from "sharp";
import type { Prisma } from "@prisma/client";

function read(f: FormData) {
  const val = (k: string) => String(f.get(k) ?? "").trim();
  const str = (k: string, max = 100, min = 1) => {
    const s = val(k);
    ensure(s.length >= min && s.length <= max, "راجع الحقول المطلوبة وطول النص.");
    return s;
  };
  const num = (k: string, max = 1000000, min = 1) => {
    const n = Number(toLatinDigits(str(k, 10)));
    ensure(Number.isInteger(n) && n >= min && n <= max);
    return n;
  };
  const phone = () => {
    const p = normalizeEgyptPhone(val("phone"));
    ensure(p, "اكتب رقم موبايل مصري صحيح.");
    return p;
  };
  return { val, str, num, phone, id: val("id"), op: val("op") };
}
function finish(path: string, error?: unknown): never {
  if (error) {
    if (!(error instanceof LocalError)) console.error("Local action failed", error instanceof Error ? error.name : "unknown");
    redirect(
      path +
        (path.includes("?") ? "&" : "?") +
        "error=" +
        encodeURIComponent(error instanceof LocalError ? error.message : "تعذّر الحفظ. راجع البيانات والتكرار."),
    );
  }
  revalidatePath("/");
  revalidatePath(path.split("?")[0]!);
  redirect(path);
}
async function image(file: FormDataEntryValue | null) {
  ensure(file instanceof File && file.size > 0 && file.size <= 1600000, "ارفع صورة JPG أو PNG أو WebP أصغر من ١٫٦ ميجا.");
  try {
    const src = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 20000000 });
    const meta = await src.metadata();
    ensure(["png", "jpeg", "webp"].includes(meta.format ?? ""));
    return new Uint8Array(
      await src.rotate().resize({ width: 1440, height: 1440, fit: "inside", withoutEnlargement: true }).webp({ quality: 83 }).toBuffer(),
    );
  } catch {
    throw new LocalError("الصورة غير صالحة. جرّب صورة أصغر بصيغة JPG.");
  }
}
async function save(tx: Prisma.TransactionClient, data: Uint8Array<ArrayBuffer>) {
  return (await tx.localMedia.create({ data: { data }, select: { id: true } })).id;
}
export async function jobAction(f: FormData) {
  const {
    user: { id: uid },
  } = await requireUser();
  const { id, op, str, val, num } = read(f);
  let path = "/services" + (id ? "?job=" + encodeURIComponent(id) : "");
  try {
    ensure(
      await consumeRateLimit("local:" + uid + ":" + (op === "request" ? "new" : "reply"), op === "request" ? 8 : 80, 600),
      "طلبات كتير. حاول بعد شوية.",
    );
    const result = await db.$transaction(async (tx) => {
      const tell = async (userId: string, key: string, title: string) =>
        notifyInTx(tx, {
          userId,
          type: "LOCAL_JOB",
          title,
          body: "افتح طلب الخدمة على روكيت لمتابعة التفاصيل.",
          data: { href: "/services?job=" + id },
          dedupeKey: "local:" + key + ":" + userId,
        });
      if (op === "request") {
        const trade = str("trade"),
          area = str("area"),
          detail = str("detail", 600, 4),
          person = val("person");
        const targets = await tx.artisan.findMany({
          where: { ...(person ? { id: person } : {}), trade, areas: { has: area }, active: true, available: true, owner: { not: null } },
          select: { id: true, owner: true },
        });
        const users = await tx.user.findMany({
          where: { id: { in: targets.map((t) => t.owner!), not: uid }, status: "ACTIVE" },
          select: { id: true },
        });
        const matches = targets.filter((t) => users.some((u) => u.id === t.owner));
        ensure(matches.length, "مفيش صنايعي متاح بالمنطقة دي للطلب أونلاين دلوقتي. جرّب الاتصال المباشر.");
        const j = await tx.localJob.create({
          data: { customer: uid, trade, area, detail, leads: { create: matches.map((t) => ({ recipient: t.owner!, artisanId: t.id })) } },
        });
        await notifyInTx(
          tx,
          ...matches.map((t) => ({
            userId: t.owner!,
            type: "LOCAL_JOB",
            title: "طلب خدمة جديد • " + trade,
            body: area,
            data: { href: "/services?job=" + j.id },
            dedupeKey: "lead:" + j.id + ":" + t.id,
          })),
        );
        return j.id;
      }
      const job = await tx.localJob.findUnique({ where: { id } });
      ensure(job);
      const mine = job.customer === uid;
      if (op === "cancel" || op === "done" || op === "review") {
        ensure(mine);
        const review = op === "review";
        const changed = await tx.localJob.updateMany({
          where: { id, customer: uid, status: review ? "done" : op === "cancel" ? "open" : "booked", stars: null },
          data: review ? { stars: num("stars", 5), review: str("detail", 240, 0) } : { status: op === "done" ? "done" : "cancelled" },
        });
        ensure(changed.count);
        if (job.winner) {
          const w = await tx.localLead.findUniqueOrThrow({ where: { id: job.winner } });
          await tell(w.recipient, op + id, review ? "تقييم جديد" : "تم تأكيد إتمام الخدمة");
        }
        return id;
      }
      const lead = str("lead");
      const l = await tx.localLead.findFirst({
        where: { id: lead, jobId: id, ...(mine ? {} : leadScope(uid)) },
        include: { artisan: true },
      });
      ensure(l && l.artisan.active && l.artisan.owner === l.recipient);
      if (op === "quote") {
        ensure(!mine && job.status === "open");
        ensure(
          (
            await tx.localLead.updateMany({
              where: { id: lead, price: null, job: { status: "open" } },
              data: { price: num("price") * 100, timing: str("detail", 160) },
            })
          ).count,
        );
        await tell(job.customer, "quote" + lead, "وصلك عرض سعر جديد");
      } else if (op === "accept") {
        ensure(mine && l.price && job.status === "open");
        ensure(
          (await tx.localJob.updateMany({ where: { id, status: "open", winner: null }, data: { status: "booked", winner: lead } })).count,
          "تم اختيار عرض بالفعل.",
        );
        await tell(l.recipient, "won" + id, "العميل اختار عرضك");
      } else {
        ensure(op === "chat" && job.status === "booked" && job.winner === lead);
        const m = await tx.localMessage.create({ data: { leadId: lead, sender: uid, body: str("detail", 700) } });
        await tell(mine ? l.recipient : job.customer, "msg" + m.id, "رسالة جديدة في طلب الخدمة");
      }
      return id;
    });
    path = "/services?job=" + result;
  } catch (e) {
    finish(path, e);
  }
  finish(path);
}

export async function adAction(f: FormData) {
  const {
    user: { id: author },
  } = await requireUser();
  const { op, id, num, str, phone, val } = read(f);
  try {
    ensure(await consumeRateLimit("ad:" + author, 10, 3600), "وصلت لحد محاولات الإعلان. جرّب بعد ساعة.");
    if (op === "pay") {
      const data = await image(f.get("receipt"));
      await db.$transaction(async (tx) => {
        const method = await tx.paymentMethodConfig.findFirst({
          where: { code: str("method"), isEnabled: true, receiverNumber: { not: null } },
        });
        ensure(method?.receiverNumber, "وسيلة الدفع غير متاحة.");
        ensure(
          (
            await tx.localAd.updateMany({
              where: { id, author, status: "draft" },
              data: { receipt: await save(tx, data), method: method.nameAr + " • " + method.receiverNumber, status: "pending" },
            })
          ).count,
        );
      });
    } else {
      const c = await config(),
        days = num("days", 90),
        priority = val("placement") === "priority",
        cost = amount(c, days, priority);
      ensure(durations.includes(days) && ["", "standard", "priority"].includes(val("placement")));
      ensure(cost === num("cost", 1000000000), "السعر اتغيّر. راجع الإجمالي واحجز من جديد.");
      const start = val("start") ? parseCairoLocal(val("start") + "T00:00") : new Date();
      ensure(start && start.getTime() < Date.now() + 366 * 86400000);
      const previous = op === "renew" ? await db.localAd.findFirst({ where: { id, author } }) : null;
      ensure(previous || op === "new");
      const data = previous ? null : await image(f.get("image"));
      await db.$transaction(async (tx) => {
        const common = previous
          ? { title: previous.title, detail: previous.detail, phone: previous.phone, image: previous.image }
          : { title: str("title", 65), detail: str("detail", 300), phone: phone(), image: await save(tx, data!) };
        await tx.localAd.create({
          data: { ...common, author, days, priority, cost, start: previous?.end && previous.end > start ? previous.end : start },
        });
      });
    }
  } catch (e) {
    finish("/ads?mine=1", e);
  }
  finish("/ads?mine=1");
}

export async function adminAction(f: FormData) {
  const { user } = await requirePermission("settings.manage");
  const { op, id, num, str, phone, val } = read(f);
  const base = "/admin/local";
  try {
    const files = op === "artisan" ? f.getAll("photos").filter((v) => v instanceof File && v.size) : [];
    ensure(files.length <= 3, "الحد الأقصى ٣ صور.");
    const images = await Promise.all(files.map(image));
    await db.$transaction(async (tx) => {
      let entityId = id || "main";
      if (op === "prices") {
        const trades = [
          ...new Set(
            str("trades", 3000)
              .split(/[,،\n]/)
              .map((t) => t.trim())
              .filter(Boolean),
          ),
        ];
        ensure(trades.length && trades.every((t) => t.length <= 60));
        const data = {
          trades,
          daily: num("daily", 100000) * 100,
          priorityDaily: num("priorityDaily", 100000) * 100,
          packages: periods.map((d) => num("days" + d) * 100),
          plans: [1, 2, 3].map((n) => num("plan" + n, 100000, 0) * 100),
        };
        await tx.localConfig.upsert({ where: { id: "main" }, update: data, create: { id: "main", ...data } });
      } else if (op === "artisan") {
        const mobile = phone(),
          trade = str("trade", 60);
        const areas = [
          ...new Set(
            str("areas", 500)
              .split(/[,،\n]/)
              .map((t) => t.trim())
              .filter(Boolean),
          ),
        ];
        ensure(val("consent") && areas.length && areas.every((a) => a.length <= 80), "راجع المناطق وموافقة صاحب الرقم.");
        const owner = val("link") ? await tx.user.findFirst({ where: { phone: mobile, status: "ACTIVE" }, select: { id: true } }) : null;
        ensure(!val("link") || owner, "مفيش حساب نشط بنفس الرقم. ضيفه للاتصال فقط لحد ما يسجل.");
        const old = id ? await tx.artisan.findUniqueOrThrow({ where: { id } }) : null;
        const plan = num("plan", 3, 0),
          until = plan ? parseCairoLocal(val("until") + "T23:59") : null;
        ensure(!plan || until, "اختار نهاية الاشتراك.");
        const photos = images.length ? await Promise.all(images.map((data) => save(tx, data))) : val("clear") ? [] : (old?.photos ?? []);
        const data = {
          name: str("name", 70),
          phone: mobile,
          trade,
          areas,
          owner: owner?.id ?? null,
          bio: str("bio", 400, 0),
          hours: str("hours", 90, 0),
          fee: val("fee") ? num("fee", 100000, 0) * 100 : null,
          active: !!val("active"),
          available: !!val("available"),
          plan,
          until,
          photos,
        };
        entityId = (id ? await tx.artisan.update({ where: { id }, data }) : await tx.artisan.create({ data })).id;
        if (old && (images.length || val("clear"))) await tx.localMedia.deleteMany({ where: { id: { in: old.photos } } });
      } else {
        ensure(["approve", "reject", "stop"].includes(op));
        const ad = await tx.localAd.findUniqueOrThrow({ where: { id } });
        const start = new Date(Math.max(Date.now(), ad.start.getTime()));
        const approve = op === "approve";
        ensure(!approve || (ad.receipt && val("paid")), "أكد استلام المبلغ قبل النشر.");
        const state = approve ? "live" : op === "stop" ? "stopped" : "rejected";
        ensure(
          (
            await tx.localAd.updateMany({
              where: { id, status: op === "stop" ? "live" : "pending" },
              data: { status: state, ...(approve ? { start, end: new Date(start.getTime() + ad.days * 86400000) } : {}) },
            })
          ).count,
        );
        await notifyInTx(tx, {
          userId: ad.author,
          type: "LOCAL_AD",
          title: approve ? "اتوافق على إعلانك" : op === "stop" ? "تم إيقاف الإعلان" : "تم رفض الإعلان",
          body: ad.title,
          data: { href: "/ads?mine=1" },
          dedupeKey: "ad:" + id + ":" + state,
        });
      }
      await writeAudit({ actorId: user.id, action: "local." + op, entityType: "Local", entityId }, tx);
    });
  } catch (e) {
    finish(base, e);
  }
  revalidatePath("/services");
  revalidatePath("/ads");
  finish(base + "?saved=1");
}
