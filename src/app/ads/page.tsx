import { rankedAds } from "@/features/local/ad-pricing";
import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentSession } from "@/server/auth/session";
import { getEnabledPaymentMethods } from "@/server/payments/methods";
import { formatCairo } from "@/lib/cairo-time";
import { activeAds, config, adState } from "@/features/local/data";
import { Frame, Id, Media, Tile, Upload, type Params } from "@/features/local/ui";
import { Submit, Duration } from "@/features/local/client";
import { adAction } from "@/features/local/actions";
export default async function Ads({ searchParams }: { searchParams: Params }) {
  const p = await searchParams,
    s = await getCurrentSession(),
    c = await config(),
    mine = !!p.mine;
  const [ads, methods] = await Promise.all([
    db.localAd.findMany({
      where: mine ? { author: s?.user.id ?? "-" } : { ...activeAds(), ...(p.show ? { id: p.show } : {}) },
      orderBy: { createdAt: "desc" },
    }),
    getEnabledPaymentMethods(),
  ]);
  const pricing = <Duration priorityDaily={c.priorityDaily} daily={c.daily} packs={c.packages} />;
  return (
    <Frame title="إعلانات المنطقة" error={p.error}>
      <nav className="lc-nav">
        <Link href="/ads">كل الإعلانات</Link>
        <Link href="/ads?mine=1">إعلاناتي</Link>
        <Link className="lc-btn" href={s ? "/ads?new=1" : "/login?next=%2Fads%3Fnew%3D1"}>
          أعلن من {c.daily / 100} ج لليوم
        </Link>
      </nav>
      {!mine && !p.show && !(p.new && s) && (
        <Link className="lc-box border-orange-500/50" href={s ? "/ads?new=1" : "/login?next=%2Fads%3Fnew%3D1"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>★ إعلان مميز على الرئيسية</strong>
            <b className="rounded-xl bg-orange-400 px-3 py-1 text-black">{(c.daily + c.priorityDaily) / 100} ج لليوم الواحد</b>
          </div>
          <p>اعرض نشاطك في المقدمة بالتناوب مع المميزين، وتابع المشاهدات والضغطات من «إعلاناتي».</p>
        </Link>
      )}
      {p.new && s ? (
        <form action={adAction} className="lc-box max-w-xl">
          <h2>إعلان جديد</h2>
          <label>
            عنوان الإعلان
            <input name="title" maxLength={65} required />
          </label>
          <label>
            التفاصيل
            <textarea name="detail" required maxLength={300} />
          </label>
          <label>
            رقم الموبايل اللي هيظهر للناس
            <input type="tel" name="phone" required />
          </label>
          <Upload name="image" label="صورة الإعلان" />
          <label>
            بداية العرض بتوقيت القاهرة (اختياري)
            <input type="date" name="start" />
          </label>
          {pricing}
          <p>كل يوم ٢٤ ساعة. المدة تبدأ بعد مراجعة التحويل أو من الموعد المحدد، أيهما أبعد. الحجز يثبّت السعر.</p>
          <Submit op="new">حجز ومتابعة الدفع</Submit>
        </form>
      ) : mine ? (
        !s ? (
          <Link className="lc-btn" href="/login?next=%2Fads%3Fnew%3D1">
            سجّل دخولك
          </Link>
        ) : (
          <>
            {!ads.length && <p>لسه معندكش إعلانات.</p>}
            <div className="lc-grid">
              {ads.map((a) => (
                <article className="lc-box" key={a.id}>
                  <Media id={a.image} alt={a.title} />
                  <h2>{a.title}</h2>
                  <strong>
                    {a.priority ? "★ مميز" : "عادي"} • {adState(a)} • {a.days} يوم • {a.cost / 100} ج
                  </strong>
                  <p>
                    البداية {formatCairo(a.start)}
                    {a.end && " • النهاية " + formatCairo(a.end)}
                  </p>
                  {a.status === "draft" ? (
                    methods.length ? (
                      <form action={adAction}>
                        <Id id={a.id} />
                        <p>حوّل {a.cost / 100} جنيه للرقم الموضح بالطريقة المختارة وارفع الإيصال للمراجعة.</p>
                        {methods.map((m, i) => (
                          <label key={m.code}>
                            <input type="radio" name="method" value={m.code} defaultChecked={!i} />
                            {m.nameAr} <bdi>{m.receiverNumber}</bdi>
                          </label>
                        ))}
                        <Upload name="receipt" label="إثبات التحويل الخاص" />
                        <Submit op="pay">إرسال للمراجعة</Submit>
                      </form>
                    ) : (
                      <p>الدفع غير متاح حاليًا. حجزك محفوظ، متحوّلش أي مبلغ.</p>
                    )
                  ) : (
                    <>
                      <p>
                        {a.views} ظهور • {a.clicks} ضغطة • {a.calls} ضغطة اتصال
                      </p>
                      {a.status !== "pending" && (
                        <details>
                          <summary>تجديد الإعلان</summary>
                          <form action={adAction}>
                            <Id id={a.id} />
                            {pricing}
                            <Submit op="renew">حجز جديد بنفس المحتوى</Submit>
                          </form>
                        </details>
                      )}
                    </>
                  )}
                </article>
              ))}
            </div>
          </>
        )
      ) : ads.length ? (
        <div className="lc-grid">
          {rankedAds(ads).map((a) => (
            <Tile a={a} key={a.id} />
          ))}
        </div>
      ) : (
        <div className="lc-box">
          <h2>مفيش إعلانات متاحة دلوقتي</h2>
          <p>عندك محل أو خدمة؟ عرّف أهل المنطقة بشغلك هنا.</p>
        </div>
      )}
    </Frame>
  );
}
