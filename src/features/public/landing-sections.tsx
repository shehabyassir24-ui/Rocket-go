import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/icon";
import { Reveal } from "@/components/ui/reveal";
import { FeatureBand } from "./feature-band";
import { TickerClient } from "./ticker-client";
import { CartVisual, DriverVisual, MerchantVisual, TrackingVisual } from "./visuals";

const WHY: { icon: IconName; title: string; text: string }[] = [
  { icon: "cart", title: "سلة واحدة لكل الأنشطة", text: "اختر من مطعم وسوبر ماركت وصيدلية في طلب واحد، وكل نشاط يجهّز جزءه." },
  { icon: "navigation", title: "تتبّع خطوة بخطوة", text: "تعرف حالة كل طلب من القبول حتى التسليم، مع إشعار عند كل تغيير." },
  { icon: "wallet", title: "دفع بالتحويل", text: "فودافون كاش أو إنستا باي، ويُراجَع الإيصال قبل تأكيد الطلب." },
  { icon: "star", title: "تقييمات حقيقية", text: "التقييم متاح فقط لمن استلم طلبه فعلاً، فتعرف مستوى كل نشاط قبل ما تطلب." },
  { icon: "shield", title: "حساب محمي", text: "تأكيد رقم الهاتف والبريد، وللمشرفين رمز استرداد إضافي." },
  { icon: "tag", title: "عروض بحدود واضحة", text: "عروض الأنشطة بمدة ونسبة معلنة، وتختفي تلقائياً عند انتهائها." },
];

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "search", title: "اختر النشاط والمنتجات", text: "تصفّح المطاعم والمحلات القريبة وأضف ما تريد إلى سلتك." },
  { icon: "upload", title: "حوّل المبلغ وأرفق الإيصال", text: "فودافون كاش أو إنستا باي، ويراجع النشاط إيصالك ويؤكد." },
  { icon: "truck", title: "تابع طلبك حتى يصلك", text: "سائق يوصّل الطلب لعنوانك، وتتابع كل خطوة من حسابك." },
];

const FAQ: { q: string; a: string }[] = [
  { q: "كيف أطلب من Rocket؟", a: "اختر النشاط، أضف المنتجات إلى السلة، أكّد العنوان، ثم حوّل المبلغ وأرفق الإيصال ليراجعه النشاط." },
  { q: "كيف أدفع؟", a: "الدفع حالياً بالتحويل اليدوي عبر فودافون كاش أو إنستا باي. لا يوجد دفع بالبطاقة." },
  { q: "هل أقدر ألغي طلبي؟", a: "نعم قبل أن يبدأ التجهيز. وبعده يُرسل طلب إلغاء ويراجعه النشاط. التفاصيل في سياسة الإلغاء." },
  { q: "أقدر أطلب حاجة مش موجودة في القائمة؟", a: "أيوه. من صفحة النشاط استخدم «اطلب بكلماتك» واكتب طلبك، وكلم المحل في شات خاص على روكيت. راجع السعر والتوصيل وأكّد طلبك من الموقع." },
  { q: "مين يقدر يقيّم النشاط؟", a: "العميل الذي استلم طلبه فقط، تقييم واحد لكل طلب، ويمكنه تعديله لاحقاً." },
  { q: "إيه هي النقاط؟", a: "على كل طلب يوصلك بتكسب نقاط مجاناً. لما تجمع كفاية تقدر تستبدلها وقت الطلب بتوصيل مجاني أو خصم على المنتجات." },
  { q: "كيف أنضم كتاجر أو سائق؟", a: "أنشئ حساباً واختر نوع حسابك. تراجع الإدارة بياناتك ثم يُفعَّل حسابك." },
];

const TICKER = ["اجمع نقاط واطلب بتوصيل مجاني", "سلة واحدة من أكثر من نشاط", "تتبّع كل طلب خطوة بخطوة", "دفع بفودافون كاش وإنستا باي", "تقييمات من عملاء استلموا فعلاً", "اطلب بكلماتك من أي نشاط"];

/** One highlight at a time, fading in and out. Decorative: hidden from assistive tech. */
export function Ticker() {
  return <TickerClient items={TICKER} />;
}

function Heading({ id, eyebrow, title, text }: { id: string; eyebrow: string; title: string; text?: string }) {
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <span className="text-sm font-bold text-accent-deep">{eyebrow}</span>
      <h2 id={id} className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h2>
      {text ? <p className="text-ink-muted">{text}</p> : null}
    </div>
  );
}

/** Marketing sections under the home page. Content only from real platform behaviour; no invented numbers. */
export function LandingSections() {
  return (
    <>
      <Reveal>
        <section className="flex flex-col gap-8" aria-labelledby="steps-title">
          <Heading id="steps-title" eyebrow="بسيطة من أول مرة" title="ثلاث خطوات وطلبك عندك" />
          <ol className="relative grid gap-4 md:grid-cols-3">
            <span aria-hidden="true" className="absolute inset-x-[16%] top-8 hidden border-t-2 border-dashed border-line-strong md:block" />
            {STEPS.map((st, i) => (
              <li key={st.title} className="relative flex flex-col gap-3 rounded-card border border-line bg-surface p-6 shadow-card">
                <span className="flex items-center gap-3">
                  <span className="flex size-11 items-center justify-center rounded-2xl bg-navy-900 text-white"><Icon name={st.icon} className="size-5" /></span>
                  <span className="font-latin text-sm font-bold text-ink-faint">0{i + 1}</span>
                </span>
                <h3 className="text-lg font-bold">{st.title}</h3>
                <p className="text-sm leading-relaxed text-ink-muted">{st.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </Reveal>

      <Reveal>
        <FeatureBand
          id="customer-title"
          tag="للعميل"
          title="اطلب أكثر"
          accent="في سلة واحدة"
          text="اطلب من أكثر من نشاط في نفس الوقت، وكل نشاط يجهّز طلبه، وتتابع كل جزء على حدة من القبول حتى التسليم."
          cta="ابدأ التسوق"
          href="/explore"
          visual={<CartVisual />}
        />
      </Reveal>

      <Reveal>
        <FeatureBand
          id="delivery-title"
          tag="التوصيل"
          title="طلبك يوصلك"
          accent="وأنت متابع"
          text="سائق يوصّل طلبك إلى عنوانك، وتتابع حالته خطوة بخطوة داخل حسابك مع إشعار عند كل تغيير."
          cta="تتبّع طلباتك"
          href="/account/orders"
          visual={<TrackingVisual />}
          flip
        />
      </Reveal>

      <Reveal>
        <section className="flex flex-col gap-8" aria-labelledby="why-title">
          <Heading id="why-title" eyebrow="ليه Rocket؟" title="مصمَّمة عشان الطلب يبقى واضح من أوله لآخره" />
          <ul className="grid gap-px overflow-hidden rounded-sheet border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
            {WHY.map((w) => (
              <li key={w.title} className="flex flex-col gap-3 bg-surface p-6">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-brand-soft text-accent-deep"><Icon name={w.icon} className="size-5" /></span>
                <p className="text-base font-bold">{w.title}</p>
                <p className="text-sm leading-relaxed text-ink-muted">{w.text}</p>
              </li>
            ))}
          </ul>
        </section>
      </Reveal>

      <Reveal>
        <FeatureBand
          id="merchant-title"
          tag="للتاجر"
          title="أدر نشاطك"
          accent="من لوحة واحدة"
          text="افتح نشاطك، أضف منتجاتك وعروضك، واستقبل طلباتك وتقييمات عملائك في مكان واحد."
          bullets={["استقبل الطلبات وقرّر قبولها", "أكّد استلام التحويل بعد مراجعة الإيصال", "أضف منتجاتك وعروضك بحدود واضحة", "أضف سائقيك وأسند لهم التوصيل", "من غير عمولة: اشتراك ثابت ورسوم بسيطة على الطلب"]}
          cta="احسب هتوفّر قد إيه"
          href="/for-merchants"
          visual={<MerchantVisual />}
          note="تصوّر توضيحي للتصميم وليس لقطة شاشة فعلية"
        />
      </Reveal>

      <Reveal>
        <FeatureBand
          id="driver-title"
          tag="للسائق"
          title="اقبل المشاوير"
          accent="القريبة منك"
          text="اختر من الطلبات المتاحة، واعرف عنوان الاستلام والتسليم قبل أن تبدأ، وتابع توصيلاتك ودخلك."
          cta="سجّل كسائق"
          href="/register?role=driver"
          visual={<DriverVisual />}
          flip
        />
      </Reveal>

      <Reveal>
        <section className="grid gap-8 lg:grid-cols-[1fr_1.6fr]" aria-labelledby="faq-title">
          <div className="flex flex-col gap-4">
            <Heading id="faq-title" eyebrow="عندك سؤال؟" title="أسئلة شائعة" text="لو سؤالك مش هنا، فريق الدعم يرد عليك." />
            <Link href="/legal/support" className="inline-flex w-fit items-center gap-2 rounded-full border border-line-strong bg-surface px-4 py-2 text-sm font-bold hover:bg-canvas">
              <Icon name="messageCircle" className="size-4" />
              تواصل مع الدعم
            </Link>
          </div>
          <div className="flex flex-col divide-y divide-line rounded-sheet border border-line bg-surface px-5 sm:px-6">
            {FAQ.map((f) => (
              <details key={f.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-bold">
                  {f.q}
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-canvas transition-transform group-open:rotate-45"><Icon name="plus" className="size-4" /></span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section aria-labelledby="join-title" className="rocket-hero dot-grid-light overflow-hidden rounded-sheet bg-navy-900 p-6 text-white sm:p-12">
          <div className="flex flex-col gap-2 text-center">
            <h2 id="join-title" className="text-3xl font-bold tracking-tight sm:text-4xl">أكثر من مجرد توصيل..</h2>
            <p className="text-xl font-bold text-accent sm:text-2xl">شريكك في كل احتياجاتك</p>
            <p className="mt-1 text-silver">اختر دورك وابدأ في دقيقة.</p>
          </div>
          <ul className="mt-8 grid gap-3 md:grid-cols-3">
            {[
              { href: "/explore", who: "للعميل", title: "اطلب الآن", text: "تصفّح الأنشطة وأضف طلبك إلى السلة.", cta: "ابدأ التسوق", icon: "cart" as const },
              { href: "/register?role=merchant", who: "للتاجر", title: "سجّل نشاطك", text: "افتح متجرك على Rocket واستقبل طلباتك.", cta: "ابدأ التسجيل", icon: "store" as const },
              { href: "/register?role=driver", who: "للسائق", title: "انضم كسائق", text: "وصّل الطلبات القريبة منك.", cta: "قدّم الآن", icon: "truck" as const },
            ].map((c) => (
              <li key={c.href}>
                <Link href={c.href} className="group flex h-full flex-col gap-2 rounded-card border border-white/10 bg-white/[0.04] p-6 backdrop-blur transition-all hover:-translate-y-0.5 hover:border-accent/60 hover:bg-white/[0.07]">
                  <span className="flex items-center justify-between">
                    <span className="text-xs font-bold text-accent">{c.who}</span>
                    <Icon name={c.icon} className="size-5 text-silver" />
                  </span>
                  <span className="text-2xl font-bold">{c.title}</span>
                  <span className="text-sm text-silver">{c.text}</span>
                  <span className="mt-auto flex items-center gap-1.5 pt-3 text-sm font-bold text-accent">{c.cta}<Icon name="arrowLeft" className="size-4 transition-transform group-hover:-translate-x-1" /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </Reveal>
    </>
  );
}
