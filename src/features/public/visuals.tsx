import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import { heightPct } from "@/lib/style-classes";

/*
 * Illustrations for the home page, drawn with the site's own components instead of pictures: they stay sharp, load
 * instantly, follow the design tokens, and never need re-drawing after a rebrand. All are decorative (aria-hidden) and
 * show the shape of the real screens, not real data.
 */

function Phone({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("relative w-60 rounded-[2.4rem] border-[7px] border-navy-800 bg-surface p-3 text-ink shadow-pop", className)}>
      <span className="absolute start-1/2 top-1.5 h-1.5 w-16 -translate-x-1/2 rounded-full bg-navy-800 rtl:translate-x-1/2" />
      <div className="flex flex-col gap-2.5 pt-3">{children}</div>
    </div>
  );
}

/** Customer: one basket holding items from two different shops. */
export function CartVisual() {
  const groups = [
    { icon: "utensils" as const, name: "مطعم", items: ["وجبة مشويات", "عصير برتقال"] },
    { icon: "cart" as const, name: "سوبر ماركت", items: ["زيت ١ لتر", "أرز ٥ كجم"] },
  ];
  return (
    <div aria-hidden="true" className="flex justify-center py-8">
      <Phone>
        <p className="text-sm font-bold">سلتك <span className="font-normal text-ink-faint">· نشاطان</span></p>
        {groups.map((g) => (
          <div key={g.name} className="flex flex-col gap-1.5 rounded-2xl border border-line p-2.5">
            <span className="flex items-center gap-1.5 text-[11px] font-bold"><span className="flex size-5 items-center justify-center rounded-md bg-brand-soft text-accent-deep"><Icon name={g.icon} className="size-3" /></span>{g.name}</span>
            {g.items.map((it) => (
              <span key={it} className="flex items-center justify-between text-[10px] text-ink-muted">{it}<span className="h-1.5 w-8 rounded-full bg-canvas" /></span>
            ))}
          </div>
        ))}
        <div className="flex items-center justify-between border-t border-dashed border-line pt-2 text-[11px] font-bold"><span>الإجمالي</span><span className="h-2 w-12 rounded-full bg-line-strong" /></div>
        <span className="flex h-9 items-center justify-center rounded-full bg-accent text-xs font-bold text-navy-950">متابعة الطلب</span>
      </Phone>
    </div>
  );
}

/** Delivery: route on a map and the order's status timeline. */
export function TrackingVisual() {
  const steps = [
    { label: "قبِل النشاط الطلب", done: true },
    { label: "قيد التجهيز", done: true },
    { label: "مع السائق", active: true },
    { label: "تم التسليم" },
  ];
  return (
    <div aria-hidden="true" className="flex w-full max-w-xs flex-col gap-3 py-8">
      <div className="relative h-32 overflow-hidden rounded-3xl bg-navy-800">
        <svg viewBox="0 0 300 130" className="absolute inset-0 size-full" fill="none">
          <path d="M0 40h300M0 95h300M70 0v130M190 0v130" stroke="rgba(255,255,255,0.06)" strokeWidth="14" />
          <path d="M40 105C90 105 80 45 140 45s70 45 120 20" stroke="#FF7A1A" strokeWidth="4" strokeLinecap="round" strokeDasharray="2 10" />
          <circle cx="40" cy="105" r="8" fill="#fff" />
          <circle cx="260" cy="65" r="11" fill="#FF7A1A" />
          <circle cx="260" cy="65" r="4" fill="#fff" />
        </svg>
        <span className="absolute start-[42%] top-7 flex size-9 items-center justify-center rounded-full bg-surface text-accent-deep shadow-pop"><Icon name="truck" className="size-4" /></span>
      </div>
      <div className="flex flex-col gap-3 rounded-3xl bg-surface p-4 text-ink shadow-pop">
        <p className="flex items-center justify-between text-xs font-bold">طلب <span className="font-latin text-ink-faint">#1024</span></p>
        <ol className="flex flex-col gap-2.5">
          {steps.map((s) => (
            <li key={s.label} className="flex items-center gap-2.5 text-xs">
              <span className={cn("relative flex size-5 shrink-0 items-center justify-center rounded-full", s.done ? "bg-success text-white" : s.active ? "bg-accent text-white" : "border-2 border-line bg-surface")}>
                {s.done ? <Icon name="check" className="size-3" /> : null}
                {s.active ? <span className="absolute inset-0 animate-ping rounded-full bg-accent/50" /> : null}
              </span>
              <span className={cn(s.active ? "font-bold" : s.done ? "text-ink-muted" : "text-ink-faint")}>{s.label}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** Merchant: a calm dashboard with today's numbers, a chart and a new order waiting for a decision. */
export function MerchantVisual() {
  const bars = [40, 62, 48, 80, 66, 92, 74];
  return (
    <div aria-hidden="true" className="flex w-full max-w-sm flex-col gap-3 py-8">
      <div className="grid grid-cols-3 gap-2">
        {[{ k: "طلبات اليوم", i: "box" as const }, { k: "قيد التجهيز", i: "clock" as const }, { k: "التقييم", i: "star" as const }].map((s) => (
          <div key={s.k} className="flex flex-col gap-2 rounded-2xl bg-surface p-3 text-ink shadow-pop">
            <span className="flex size-7 items-center justify-center rounded-lg bg-brand-soft text-accent-deep"><Icon name={s.i} className="size-3.5" /></span>
            <span className="h-2.5 w-10 rounded-full bg-line-strong" />
            <span className="text-[10px] text-ink-faint">{s.k}</span>
          </div>
        ))}
      </div>
      <div className="flex h-28 items-end gap-2 rounded-2xl bg-surface p-4 shadow-pop">
        {bars.map((h, i) => (
          <span key={i} className={cn("flex-1 rounded-t-md", heightPct(h), i === 5 ? "bg-accent" : "bg-navy-700/15")} />
        ))}
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-surface p-3 text-ink shadow-pop">
        <span className="flex size-9 items-center justify-center rounded-xl bg-success-soft text-success-ink"><Icon name="bell" className="size-4" /></span>
        <div className="flex flex-1 flex-col gap-1"><span className="text-xs font-bold">طلب جديد</span><span className="h-1.5 w-20 rounded-full bg-canvas" /></div>
        <span className="rounded-full bg-accent px-3 py-1.5 text-[11px] font-bold text-navy-950">قبول</span>
      </div>
    </div>
  );
}

/** Driver: pickup and drop-off of one trip, and the slide to confirm. */
export function DriverVisual() {
  return (
    <div aria-hidden="true" className="flex w-full max-w-xs flex-col gap-3 py-8">
      <div className="flex flex-col gap-4 rounded-3xl bg-surface p-5 text-ink shadow-pop">
        <p className="flex items-center justify-between text-xs font-bold">مشوار متاح<span className="rounded-full bg-success-soft px-2 py-0.5 text-[10px] text-success-ink">قريب منك</span></p>
        <div className="relative flex flex-col gap-4 ps-6">
          <span className="absolute start-[7px] top-2 h-[calc(100%-1rem)] border-s-2 border-dashed border-line-strong" />
          {[{ t: "الاستلام", c: "bg-navy-900" }, { t: "التسليم", c: "bg-accent" }].map((p) => (
            <div key={p.t} className="relative flex flex-col gap-1">
              <span className={cn("absolute -start-6 top-0.5 size-4 rounded-full border-[3px] border-surface shadow", p.c)} />
              <span className="text-[11px] font-bold">{p.t}</span>
              <span className="h-1.5 w-28 rounded-full bg-canvas" />
            </div>
          ))}
        </div>
        <div className="relative flex h-11 items-center rounded-full bg-navy-900 p-1">
          <span className="flex size-9 items-center justify-center rounded-full bg-accent text-navy-950"><Icon name="chevronLeft" className="size-4" /></span>
          <span className="flex-1 text-center text-[11px] font-bold text-white/80">اسحب لتأكيد الاستلام</span>
        </div>
      </div>
    </div>
  );
}
