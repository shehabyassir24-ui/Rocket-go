"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

interface Faq {
  q: string;
  a: string;
  link?: { href: string; label: string };
}

// Ready-made answers. No AI model and no data leaves the page: the customer taps a question and reads the answer.
const CUSTOMER: Faq[] = [
  { q: "أطلب إزاي؟", a: "اختار المحل، ضيف اللي عاوزه للسلة، وبعدين «تأكيد الطلب». تقدر تطلب من كذا محل في نفس السلة، وكل محل بيجهز طلبه لوحده.", link: { href: "/explore", label: "ابدأ تصفح المحلات" } },
  { q: "بدفع إزاي؟", a: "بعد ما تأكد الطلب، بتحوّل تمن كل محل على رقم فودافون كاش أو انستا باي اللي ظاهر في صفحة الطلب، وترفع صورة الإيصال ورقم العملية. المحل بيتأكد ويبدأ يجهز." },
  { q: "التوصيل بكام؟", a: "رسوم التوصيل بتتحسب حسب منطقة عنوانك، وبتظهرلك قبل ما تأكد الطلب. لو طلبت من أكتر من محل، كل محل ليه رسوم توصيل." },
  { q: "الطلب هيوصل إمتى؟", a: "بيعتمد على المحل والمسافة، وغالباً في خلال ساعة. تقدر تتابع حالة طلبك خطوة بخطوة، ولما السائق يتحرك بتشوفه على الخريطة.", link: { href: "/account/orders", label: "طلباتي" } },
  { q: "النقاط بتاعتي بتعمل إيه؟", a: "مع كل طلب يوصلك بتكسب نقاط. لما تجمع كفاية تقدر تاخد توصيل مجاني أو خصم على المنتجات من صفحة تأكيد الطلب. ولو الطلب اتلغى نقاطك بترجعلك.", link: { href: "/account/stars", label: "نقاطي" } },
  { q: "عاوز ألغي الطلب", a: "قبل ما المحل يوافق تقدر تلغي على طول من صفحة الطلب. بعد الموافقة بتبعت «طلب إلغاء» والمحل بيقرر. لو كنت دفعت، فلوسك بترجعلك." },
  { q: "في مشكلة في طلبي", a: "افتح الطلب واضغط «شكوى» واكتب المشكلة، والإدارة هتتابع معاك. تقدر كمان تكلم المحل في شات الطلب.", link: { href: "/account/orders", label: "افتح طلباتي" } },
  { q: "إزاي أكسب نقاط أكتر؟", a: "ادعي صحابك من صفحة «ادعي صاحبك»: كل صاحب يسجّل بالكود بتاعك ويوصله أول طلب، انتو الاتنين بتاخدوا نقاط هدية.", link: { href: "/account/invite", label: "ادعي صاحبك" } },
  { q: "أحفظ محل بحبه إزاي؟", a: "افتح صفحة المحل ودوس «ضيف للمفضلة»، وهتلاقيه في «المفضلة» في حسابك علشان تطلب منه بضغطة.", link: { href: "/account/favorites", label: "المفضلة" } },
  { q: "عندي اقتراح أو نفسي في محل معين", a: "ابعتلنا من صفحة «الاقتراحات» في حسابك: تقدر ترشّح محل نضيفه، أو ميزة جديدة، أو حاجة تسهّل عليك. بنرد على كل اقتراح، وتقدر تأيد اقتراحات غيرك.", link: { href: "/account/suggestions", label: "ابعت اقتراح" } },
  { q: "الإشعارات مش بتوصلني", a: "ادخل «الإشعارات» من حسابك واضغط «تفعيل الإشعارات» ووافق في المتصفح. على الآيفون لازم تضيف الموقع للشاشة الرئيسية الأول." },
];

const MERCHANT: Faq[] = [
  { q: "فيه عمولة على التاجر؟", a: "لأ. التاجر بيدفع اشتراك شهري ثابت ورسوم بسيطة على كل طلب، من غير أي نسبة من المبيعات. احسب هتوفّر قد إيه مقارنة بمنصات العمولة.", link: { href: "/for-merchants", label: "احسب التوفير" } },
  { q: "أسجل محلي إزاي؟", a: "اعمل حساب تاجر، ضيف بيانات محلك ومنتجاتك، والإدارة بتراجع وتفعّل المحل. أول شهر مجاناً.", link: { href: "/register?role=merchant", label: "سجّل محلك" } },
  { q: "الاشتراك بكام؟", a: "الباقة الأساسية 99 جنيه في الشهر، والمميزة 198 جنيه (محلك بيظهر في الأول بعلامة «مميز» وعروض مجانية أكتر). وفيه اشتراك سنوي بسعر 10 شهور بس. ومفيش عمولة على مبيعاتك." },
  { q: "في رسوم على الطلبات؟", a: "رسوم بسيطة ثابتة على كل طلب بتوافق عليه، بتتخصم من رصيدك المشحون مقدماً، وبترجعلك لو الطلب اتلغى." },
  { q: "فلوس الطلبات بتوصلني إزاي؟", a: "العميل بيحوّل على رقم فودافون كاش أو انستا باي بتاعك مباشرة. اكتب أرقامك في «بيانات النشاط»، وأكد استلام الفلوس من صفحة الطلب.", link: { href: "/merchant/profile", label: "بيانات النشاط" } },
  { q: "عندي فكرة تسهّل شغلي", a: "ابعتها من «الاقتراحات» في لوحة التاجر. ممكن كمان ترشّح محل تعرفه ينضم لـ Rocket. بنرد على كل اقتراح وبنبلغك لما يتنفذ.", link: { href: "/merchant/suggestions", label: "ابعت اقتراح" } },
  { q: "أعمل عرض إزاي؟", a: "من «العروض» في لوحة التاجر. كل باقة ليها عدد عروض مجاني كل شهر، وتقدر تزود عروض بسعر بسيط." },
];

export function FaqAssistant() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"customer" | "merchant">("customer");
  const [picked, setPicked] = useState<Faq | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    panelRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (pathname?.startsWith("/merchant")) setTab("merchant");
  }, [pathname]);

  // Admins and drivers have their own tools; the assistant is for customers and shops.
  if (!pathname || pathname === "/services" || pathname === "/ads" || pathname.startsWith("/admin") || pathname.startsWith("/driver")) return null;
  // Keep the floating FAQ clear of order entry and the customer/merchant chat.
  if (/^\/(shops\/[^/]+|(merchant|account)\/(wanted|orders)\/[^/]+)\/?$/.test(pathname)) return null;
  const list = tab === "customer" ? CUSTOMER : MERCHANT;

  return (
    <div className="fixed bottom-20 end-4 z-30 flex flex-col items-end gap-2 lg:bottom-6">
      {open ? (
        <div
          ref={panelRef}
          tabIndex={-1}
          role="dialog"
          aria-label="مساعد Rocket"
          className="rk-surface-in flex max-h-[70dvh] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-card border border-line bg-surface shadow-xl outline-none"
        >
          <div className="flex items-center justify-between gap-2 bg-navy-950 px-4 py-3 text-white">
            <p className="font-bold">مساعد Rocket</p>
            <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق" className="rounded-full p-1 hover:bg-white/10"><Icon name="x" className="size-5" /></button>
          </div>
          <div className="grid grid-cols-2 gap-1 border-b border-line p-2 text-sm font-semibold">
            {(["customer", "merchant"] as const).map((t) => (
              <button key={t} type="button" onClick={() => { setTab(t); setPicked(null); }} className={cn("rounded-full px-3 py-1.5", tab === t ? "bg-navy-900 text-white" : "text-ink-muted hover:bg-canvas")}>
                {t === "customer" ? "أنا عميل" : "أنا صاحب محل"}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-3 overflow-y-auto p-3 text-sm" aria-live="polite">
            <p className="rounded-card rounded-ss-none bg-canvas p-3">أهلاً بيك! اختار سؤالك وهرد عليك على طول.</p>
            {picked ? (
              <>
                <p className="ms-auto max-w-[85%] rounded-card rounded-se-none bg-brand-soft p-3 font-semibold">{picked.q}</p>
                <div className="max-w-[90%] rounded-card rounded-ss-none bg-canvas p-3 leading-7">
                  <p>{picked.a}</p>
                  {picked.link ? <Link href={picked.link.href} onClick={() => setOpen(false)} className="mt-2 inline-block font-semibold text-brand underline">{picked.link.label}</Link> : null}
                </div>
                <button type="button" onClick={() => setPicked(null)} className="w-fit text-xs font-semibold text-ink-muted underline">أسئلة تانية</button>
              </>
            ) : (
              <ul className="flex flex-col gap-2">
                {list.map((f) => (
                  <li key={f.q}>
                    <button type="button" onClick={() => setPicked(f)} className="w-full rounded-control border border-line px-3 py-2 text-start font-semibold hover:border-brand hover:bg-brand-soft/40">{f.q}</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? "إغلاق مساعد Rocket" : "عندك سؤال؟ افتح مساعد Rocket"}
        className="flex items-center gap-2 rounded-full bg-accent px-4 py-3 font-bold text-navy-900 shadow-lg hover:bg-accent-hover"
      >
        <Icon name={open ? "x" : "messageCircle"} className="size-5" />
        <span className="hidden text-sm sm:inline">{open ? "إغلاق" : "عندك سؤال؟"}</span>
      </button>
    </div>
  );
}
