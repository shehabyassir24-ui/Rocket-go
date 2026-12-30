import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentSession } from "@/server/auth/session";
import { db } from "@/lib/db";
import { Frame, Id, Media, type Params } from "@/features/local/ui";
import { jobAction } from "@/features/local/actions";
import { Refresh, Submit } from "@/features/local/client";
import { config, directory, ratings, leadScope, level, status, getRoom, tiers } from "@/features/local/data";
import { PushPrompt } from "@/features/pwa/push-toggle";
import { formatCairo } from "@/lib/cairo-time";

async function Room({ uid, id }: { uid: string; id: string }) {
  const room = await getRoom(id, uid);
  if (!room) notFound();
  const { job, leads, customer } = room;
  const open = job.status === "open";
  return (
    <>
      <Refresh />
      <section className="lc-box">
        <h2>
          {job.trade} • {job.area}
        </h2>
        <p>{job.detail}</p>
        <strong>{status[job.status]}</strong>
        {customer && open && (
          <form action={jobAction}>
            <Id id={id} />
            <Submit op="cancel">إلغاء الطلب</Submit>
          </form>
        )}
        {customer && open && !leads.length && <p>بعتنا طلبك للصنايعية المتاحين. العروض هتظهر هنا.</p>}
      </section>
      {leads.map((l) => {
        const winner = job.winner === l.id;
        if (!open && !winner) return null;
        const ids = (
          <>
            <Id id={id} />
            <input type="hidden" name="lead" value={l.id} />
          </>
        );
        return (
          <article className="lc-box" key={l.id}>
            <h2>
              {customer ? l.artisan.name : "عرضك"} {winner && " • العرض المختار"}
            </h2>
            {l.price ? (
              <>
                <strong>
                  {l.price / 100} ج.م • {l.timing}
                </strong>
                {customer && open && (
                  <form action={jobAction}>
                    {ids}
                    <p>اختيار العرض بيفتح شات خاص مع الصنايعي. الدفع بينكم مباشرة.</p>
                    <Submit op="accept">اختيار العرض</Submit>
                  </form>
                )}
              </>
            ) : (
              open &&
              !customer && (
                <form action={jobAction}>
                  {ids}
                  <label>
                    السعر بالجنيه
                    <input type="number" name="price" min="1" max="1000000" required />
                  </label>
                  <label>
                    ميعاد الوصول وتفاصيل التكلفة
                    <input name="detail" maxLength={160} required />
                  </label>
                  <Submit op="quote">تقديم العرض</Submit>
                </form>
              )
            )}
            {winner && (
              <>
                <h2>المحادثة الخاصة</h2>
                <div className="grid gap-2" aria-live="polite">
                  {l.messages.map((m) => (
                    <div
                      key={m.id}
                      className={
                        "max-w-[90%] rounded-2xl p-3 " + (m.sender === uid ? "bg-brand-soft" : "justify-self-end border border-line")
                      }
                    >
                      <small>
                        {m.sender === uid ? "أنت" : customer ? l.artisan.name : "العميل"} • {formatCairo(m.createdAt)}
                      </small>
                      <p>{m.body}</p>
                    </div>
                  ))}
                </div>
                {job.status === "booked" && (
                  <>
                    <form action={jobAction}>
                      {ids}
                      <input placeholder="اكتب رسالتك" aria-label="رسالتك" name="detail" maxLength={700} required />
                      <Submit op="chat">إرسال</Submit>
                    </form>
                    {customer && (
                      <details>
                        <summary>خلصت الخدمة؟</summary>
                        <form action={jobAction}>
                          {ids}
                          <Submit op="done">تأكيد الإتمام وإغلاق الشات</Submit>
                        </form>
                      </details>
                    )}
                  </>
                )}
                {customer && job.status === "done" && !job.stars && (
                  <form action={jobAction}>
                    {ids}
                    <label>
                      تقييم الخدمة
                      <select name="stars">
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} من ٥
                          </option>
                        ))}
                      </select>
                    </label>
                    <input name="detail" maxLength={240} placeholder="رأيك للنشر (اختياري)" />
                    <Submit op="review">نشر التقييم</Submit>
                  </form>
                )}
                {job.stars && (
                  <p>
                    التقييم {job.stars} / ٥ • {job.review}
                  </p>
                )}
              </>
            )}
          </article>
        );
      })}
    </>
  );
}
export default async function Services({ searchParams }: { searchParams: Params }) {
  const p = await searchParams,
    s = await getCurrentSession(),
    uid = s?.user.id;
  const nav = (
    <nav className="lc-nav">
      <Link href="/services">الدليل</Link>
      <Link href="/services?mine=1">طلباتي وعروضي</Link>
      <Link className="lc-btn" href="/services?new=1">
        اطلب خدمة
      </Link>
    </nav>
  );
  const frame = (node: React.ReactNode) => (
    <Frame title="صنايعية وخدمات" error={p.error}>
      {nav}
      {uid && <PushPrompt text="خليك متابع عروض الأسعار ورسائل طلبات الخدمة." />}
      {node}
    </Frame>
  );
  if (!uid && (p.job || p.mine || p.new))
    return frame(
      <Link className="lc-btn" href="/login?next=/services">
        سجّل دخولك عشان تتابع الطلبات
      </Link>,
    );
  if (uid && p.job) return frame(<Room uid={uid} id={p.job} />);
  if (uid && p.mine) {
    const list = await db.localJob.findMany({
      where: { OR: [{ customer: uid }, { leads: { some: leadScope(uid) } }] },
      orderBy: { createdAt: "desc" },
    });
    return frame(
      <>
        <Refresh />
        {list.length ? (
          list.map((j) => (
            <Link className="lc-box" key={j.id} href={"/services?job=" + j.id}>
              <strong>
                {j.customer === uid ? "طلبي" : "طلب وارد"} • {j.trade} • {j.area}
              </strong>
              <p className="line-clamp-2">{j.detail}</p>
              <small>
                {formatCairo(j.createdAt)} • {status[j.status]}
              </small>
            </Link>
          ))
        ) : (
          <p>مفيش طلبات لسه.</p>
        )}
      </>,
    );
  }
  const [all, c, scores] = await Promise.all([directory(p.q), config(), ratings()]);
  const workers = all.filter((a) => (!p.trade || a.trade === p.trade) && (!p.person || a.id === p.person));
  if (p.new) {
    const online = workers.filter((a) => a.available && a.owner && a.owner !== uid);
    const trades = [...new Set(online.map((a) => a.trade))];
    const t = trades.find((x) => x === p.type) ?? trades[0];
    if (!t) return frame(<p className="lc-box">مفيش صنايعية متاحين للطلبات أونلاين حاليًا. تقدر تتصل بأي رقم منشور في الدليل.</p>);
    return frame(
      <section className="lc-box">
        <h2>{p.person ? "طلب خاص لـ " + online[0]?.name : "اختار التخصص"}</h2>
        {!p.person && (
          <nav className="lc-nav">
            {trades.map((x) => (
              <Link className={t === x ? "lc-pill" : ""} key={x} href={"/services?new=1&type=" + encodeURIComponent(x)}>
                {x}
              </Link>
            ))}
          </nav>
        )}
        <form key={t} action={jobAction}>
          <input type="hidden" name="person" value={p.person ?? ""} />
          <input type="hidden" name="trade" value={t} />
          <label>
            منطقة الخدمة • {t}
            <select name="area">
              {[...new Set(online.filter((a) => a.trade === t).flatMap((a) => a.areas))].map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            محتاج إيه؟
            <textarea
              name="detail"
              required
              minLength={4}
              maxLength={600}
              placeholder="مثلاً فيه تسريب تحت الحوض، محتاج حد النهارده بعد العصر"
            />
          </label>
          <p>
            {p.person ? "الطلب هيوصل للصنايعي المختار بس." : "الوصف هيوصل للصنايعية المتاحين في التخصص والمنطقة."} سيب رقمك وعنوانك التفصيلي
            للشات بعد اختيار العرض.
          </p>
          <Submit op="request">اطلب عرض سعر</Submit>
        </form>
      </section>,
    );
  }
  return frame(
    <>
      <form className="lc-search" action="/services">
        <input name="q" defaultValue={p.q} placeholder="دور على سباك، نجار أو منطقة" aria-label="بحث في الخدمات" />
        <select aria-label="التخصص" name="trade" defaultValue={p.trade}>
          <option value="">كل التخصصات</option>
          {[...new Set([...c.trades, ...all.map((a) => a.trade)])].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button className="lc-btn">بحث</button>
      </form>
      {!workers.length && (
        <section className="lc-box">
          <h2>{p.q || p.trade ? "مفيش نتيجة مطابقة" : "الدليل لسه بيتجهّز"}</h2>
          <p>هنا هتلاقي أرقام الصنايعية ومناطق شغلهم وتقدر تقارن عروضهم.</p>
          <Link href="/services">عرض الكل</Link>
        </section>
      )}
      <div className="lc-grid">
        {workers.map((a) => {
          const r = scores.get(a.id) ?? [];
          return (
            <article key={a.id} className="lc-box">
              <div className="flex flex-wrap items-center gap-2">
                <span className="lc-pill">{a.trade}</span>
                {level(a) >= 2 && <small>ظهور مموّل</small>}
                <small>{a.available ? "متاح" : "غير متاح حاليًا"}</small>
              </div>
              <h2>{a.name}</h2>
              <p>{a.areas.join("، ")}</p>
              <p>
                {a.fee !== null ? "معاينة من " + a.fee / 100 + " ج • " : ""}
                {r.length ? "★ " + (r.reduce((v, b) => v + b.stars, 0) / r.length).toFixed(1) + " (" + r.length + ")" : "لسه مفيش تقييمات"}
              </p>
              <details open={!!p.person}>
                <summary>الملف والأعمال والتقييمات</summary>
                <p>{a.hours}</p>
                <p>{a.bio}</p>
                {a.photos.map((i) => (
                  <Media id={i} key={i} alt={"شغل " + a.name} />
                ))}
                {r.map((v, i) => (
                  <p key={i}>
                    ★ {v.stars} {v.review}
                  </p>
                ))}
              </details>
              <nav className="lc-nav">
                <a href={"tel:" + a.phone} className="lc-btn">
                  اتصال <bdi>{a.phone}</bdi>
                </a>
                {a.owner && a.available && a.owner !== uid && <Link href={"/services?new=1&person=" + a.id}>طلب خاص</Link>}
              </nav>
            </article>
          );
        })}
      </div>
      <details className="lc-box">
        <summary>باقات الظهور للصنايعية</summary>
        <p>الإدراج الأساسي مجاني. التفعيل عن طريق الإدارة.</p>
        {c.plans.map((n, i) => (
          <p key={i}>
            {tiers[i + 1]} • {n / 100} ج شهريًا • {["ملف وأعمال", "ظهور متقدم", "ظهور في الرئيسية"][i]}
          </p>
        ))}
      </details>
    </>,
  );
}
