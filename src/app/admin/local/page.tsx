import Link from "next/link";
import type { Artisan } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/server/auth/guards";
import { config, adState, tiers, periods, level, status } from "@/features/local/data";
import { adminAction } from "@/features/local/actions";
import { Id, Media, Upload, type Params } from "@/features/local/ui";
import { Submit } from "@/features/local/client";
import { formatCairo } from "@/lib/cairo-time";
function Editor({ a, trades }: { a?: Artisan; trades: string[] }) {
  return (
    <form action={adminAction}>
      <Id id={a?.id ?? ""} />
      <div className="lc-grid">
        <label>
          اسم الصنايعي
          <input name="name" required maxLength={70} defaultValue={a?.name} />
        </label>
        <label>
          الموبايل
          <input name="phone" required type="tel" defaultValue={a?.phone} />
        </label>
        <label>
          التخصص
          <select name="trade" defaultValue={a?.trade}>
            {[...new Set([...trades, ...(a ? [a.trade] : [])])].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          المناطق بفاصلة بين كل اسمين
          <input name="areas" required defaultValue={a?.areas.join("، ") ?? "تفتيش كفر سعد"} />
        </label>
        <label>
          مواعيد العمل
          <input name="hours" defaultValue={a?.hours} />
        </label>
        <label>
          المعاينة بالجنيه (اختياري)
          <input name="fee" type="number" min="0" defaultValue={a?.fee != null ? a.fee / 100 : ""} />
        </label>
        <label>
          الباقة
          <select name="plan" defaultValue={a?.plan ?? 0}>
            {tiers.map((t, i) => (
              <option value={i} key={i}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          آخر يوم للباقة المدفوعة
          <input type="date" name="until" defaultValue={a?.until?.toLocaleDateString("sv-SE", { timeZone: "Africa/Cairo" })} />
        </label>
      </div>
      <label>
        نبذة عن الشغل
        <textarea name="bio" maxLength={400} defaultValue={a?.bio} />
      </label>
      <Upload multi name="photos" label="صور الأعمال (الرفع يستبدل الصور السابقة)" />
      {a?.photos.length ? (
        <>
          <div className="flex">
            {a.photos.map((id) => (
              <Media key={id} id={id} alt="عمل سابق" />
            ))}
          </div>
          <label>
            <input type="checkbox" name="clear" />
            مسح الصور السابقة
          </label>
        </>
      ) : null}
      <label>
        <input type="checkbox" name="active" defaultChecked={a?.active ?? true} />
        نشر الملف
      </label>
      <label>
        <input type="checkbox" name="available" defaultChecked={a?.available ?? true} />
        متاح للطلبات
      </label>
      <label>
        <input type="checkbox" name="link" defaultChecked={!!a?.owner} />
        تحققت بنفسي من صاحب الحساب بنفس الرقم وأريد ربط الطلبات والشات به
      </label>
      <label>
        <input type="checkbox" name="consent" required />
        صاحب الرقم وافق على نشر بياناته
      </label>
      <Submit op="artisan">حفظ الصنايعي</Submit>
    </form>
  );
}
export default async function LocalAdmin({ searchParams }: { searchParams: Params }) {
  await requirePermission("settings.manage");
  const p = await searchParams;
  const [c, people, ads, jobs] = await Promise.all([
    config(),
    db.artisan.findMany({ orderBy: { createdAt: "desc" } }),
    db.localAd.findMany({ orderBy: { createdAt: "desc" } }),
    db.localJob.findMany({ orderBy: { createdAt: "desc" }, take: 50, include: { _count: { select: { leads: true } } } }),
  ]);
  const pending = ads.filter((a) => a.status === "pending");
  return (
    <div className="lc">
      <h1 className="text-2xl font-bold">الخدمات والإعلانات</h1>
      {p.error && (
        <div role="alert" className="lc-box">
          {p.error}
        </div>
      )}
      {p.saved && <p role="status">تم الحفظ</p>}
      <nav className="lc-nav">
        <a href="#ads">مراجعة الإعلانات ({pending.length})</a>
        <a href="#people">الصنايعية ({people.length})</a>
        <a href="#jobs">الطلبات</a>
        <Link href="/admin/settings">وسائل الدفع</Link>
      </nav>
      <details className="lc-box">
        <summary>الأسعار والتخصصات • اليوم {c.daily / 100} جنيه</summary>
        <form action={adminAction}>
          <p>الأسعار بالجنيه للحجوزات الجديدة. الباقات لها سعر مستقل.</p>
          <div className="lc-grid">
            <label>
              سعر اليوم
              <input name="daily" type="number" min="1" required defaultValue={c.daily / 100} />
            </label>
            <label>
              تكلفة التمييز الإضافية لكل يوم بالجنيه
              <input name="priorityDaily" type="number" min="1" max="100000" required defaultValue={c.priorityDaily / 100} />
            </label>
            {periods.map((d, i) => (
              <label key={d}>
                إعلان {d} يوم
                <input name={"days" + d} type="number" min="1" required defaultValue={c.packages[i]! / 100} />
              </label>
            ))}
            {c.plans.map((v, i) => (
              <label key={i}>
                اشتراك {tiers[i + 1]} الشهري
                <input type="number" name={"plan" + (i + 1)} required min="0" defaultValue={v / 100} />
              </label>
            ))}
          </div>
          <label>
            التخصصات بفاصلة أو سطر جديد
            <textarea name="trades" required defaultValue={c.trades.join("، ")} />
          </label>
          <Submit op="prices">حفظ التسعير والتخصصات</Submit>
        </form>
      </details>
      <section id="people" className="lc-box">
        <h2>دليل الصنايعية</h2>
        <details>
          <summary>＋ إضافة صنايعي</summary>
          <Editor trades={c.trades} />
        </details>
        {people.map((a) => (
          <details key={a.id}>
            <summary>
              {a.name} • {a.trade} • {tiers[level(a)]} • {!a.active ? "مخفي" : a.owner ? "مرتبط" : "اتصال فقط"}
            </summary>
            <Editor a={a} trades={c.trades} />
          </details>
        ))}
      </section>
      <section id="ads" className="lc-box">
        <h2>الإعلانات • {ads.filter((a) => a.end).reduce((n, a) => n + a.cost, 0) / 100} جنيه حجوزات معتمدة</h2>
        <p>حجوزات مميزة معتمدة · {ads.filter((a) => a.priority && a.end).length} بإجمالي {ads.reduce((sum, a) => sum + (a.priority && a.end ? a.cost : 0), 0) / 100} جنيه شامل سعر الإعلان.</p>
        {!ads.length && <p>مفيش حجوزات لسه.</p>}
        {[...pending, ...ads.filter((a) => a.status !== "pending")].map((a) => (
          <details key={a.id}>
            <summary>
              {a.priority ? "★ مميز" : "عادي"} • {adState(a)} • {a.title} • {a.cost / 100} ج
            </summary>
            <p>
              {a.detail} • <bdi>{a.phone}</bdi> • {a.days} يوم من {formatCairo(a.start)}
            </p>
            <Media id={a.image} alt="الإعلان" />
            {a.receipt && (
              <>
                <p>إثبات التحويل • {a.method}</p>
                <Media id={a.receipt} alt="الإيصال" />
              </>
            )}
            <p>
              {a.views} ظهور • {a.clicks} ضغطة • {a.calls} اتصال
            </p>
            {a.status === "pending" && (
              <>
                <form action={adminAction}>
                  <Id id={a.id} />
                  <label>
                    <input required type="checkbox" name="paid" />
                    راجعت حساب الاستلام وتأكدت إن المبلغ وصل والتحويل غير مكرر
                  </label>
                  <Submit op="approve">اعتماد ونشر</Submit>
                </form>
                <form action={adminAction}>
                  <Id id={a.id} />
                  <Submit op="reject">رفض الإعلان</Submit>
                </form>
              </>
            )}
            {a.status === "live" && a.end && a.end > new Date() && (
              <form action={adminAction}>
                <Id id={a.id} />
                <Submit op="stop">إيقاف الإعلان</Submit>
              </form>
            )}
          </details>
        ))}
      </section>
      <section id="jobs" className="lc-box">
        <h2>آخر طلبات الخدمات</h2>
        {jobs.map((j) => (
          <p key={j.id}>
            {j.trade} • {j.area} • {status[j.status]} • وصل لـ {j._count.leads} • {formatCairo(j.createdAt)}
          </p>
        ))}
      </section>
    </div>
  );
}
