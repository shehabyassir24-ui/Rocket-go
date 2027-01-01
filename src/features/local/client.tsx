"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import { amount, durations } from "./ad-pricing";
import Link from "next/link";
export function Submit({ children, op }: { children: React.ReactNode; op?: string }) {
  const { pending } = useFormStatus();
  return (
    <>
      <input type="hidden" name="op" value={op} />
      <button className="lc-btn" disabled={pending} value={op}>
        {pending ? "لحظة…" : children}
      </button>
    </>
  );
}
export function Duration({ daily, priorityDaily, packs }: { daily: number; priorityDaily: number; packs: number[] }) {
  const [days, set] = useState(1);
  const [priority, choose] = useState(false);
  const prices = { daily, packages: packs, priorityDaily };
  const cost = amount(prices, days, priority);
  return (
    <>
      <label>
        المدة
        <select name="days" value={days} onChange={(e) => set(+e.target.value)}>
          {durations.map((n) => (
            <option key={n} value={n}>
              {n} {n === 1 || n > 10 ? "يوم" : "أيام"}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="grid min-w-0 gap-2">
        <legend className="mb-2 font-bold">مكان ظهور الإعلان</legend>
        {[false, true].map((premium) => (
          <label key={String(premium)} className={`cursor-pointer rounded-2xl border p-3 motion-safe:transition-colors ${priority === premium ? "border-orange-500 bg-orange-500/10" : "border-line"}`}>
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span><input type="radio" required name="placement" value={premium ? "priority" : "standard"}
                checked={premium === priority} onChange={() => choose(premium)} />{premium ? "★ مميز" : "عادي"}</span>
              <b>{amount(prices, days, premium) / 100} ج.م</b>
            </span>
            <span className="mt-1 block text-sm text-ink-muted">
              {premium ? "أولوية في الرئيسية وقائمة الإعلانات بالتناوب مع المميزين، وشارة مميز." : "ظهور في الرئيسية وقائمة الإعلانات بعد الإعلانات المميزة."}
            </span>
          </label>
        ))}
      </fieldset>
      <input type="hidden" name="cost" value={cost} />
      <div aria-live="polite" className="rounded-xl bg-surface-muted p-3">
        {priority && <p className="text-sm">الإعلان {amount(prices, days) / 100} ج + التمييز {priorityDaily * days / 100} ج</p>}
        <strong>إجمالي الحجز {cost / 100} ج.م</strong>
      </div>
    </>
  );
}
export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    const fn = () => {
      if (!document.hidden) router.refresh();
    };
    const t = setInterval(fn, 12000);
    document.addEventListener("visibilitychange", fn);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", fn);
    };
  }, [router]);
  return null;
}
export function AdTile({
  id,
  image,
  title,
  phone,
  detail,
  end,
  priority,
  compact = false,
}: {
  id: string;
  image: string;
  title: string;
  phone: string;
  detail: string;
  end: number;
  priority: boolean;
  compact?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const [expired, set] = useState(false);
  const hit = useCallback((kind: string) => {
    void fetch("/local/metrics?id=" + id + "&kind=" + kind, { method: "POST", keepalive: true }).catch(() => {});
  }, [id]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    function check() {
      if (Date.now() >= end) set(true);
    }
    check();
    const t = setInterval(check, 15000);
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          hit("views");
          obs.disconnect();
        }
      },
      { threshold: 0.45 },
    );
    obs.observe(el);
    return () => {
      clearInterval(t);
      obs.disconnect();
    };
  }, [end, hit]);
  if (expired) return null;
  return (
    <article id={"ad-" + id} ref={ref} className="lc-box scroll-mt-24">
      <Link prefetch={false} onClick={() => hit("clicks")} href={"/ads?show=" + id} className="block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          alt={title} width={640} height={compact ? 320 : 480}
          className={compact ? "w-full h-40 rounded-xl object-contain bg-surface-muted" : "w-full h-64 sm:h-80 rounded-xl object-contain"}
          loading="lazy" decoding="async"
          src={"/local/media?id=" + encodeURIComponent(image) + "&w=640"}
          srcSet={[320,640,960].map(w => `/local/media?id=${encodeURIComponent(image)}&w=${w} ${w}w`).join(", ")}
          sizes={compact ? "(min-width: 1024px) 360px, 100vw" : "(min-width: 640px) 50vw, 100vw"}
        />
        <div className="mt-3 flex items-center gap-3">
          <span className="lc-pill shrink-0 text-xs">{priority ? "★ مميز · مموّل" : "مموّل"}</span>
          <strong>{title}</strong>
        </div>
      </Link>
      {!compact && (
        <>
          <p>{detail}</p>
          <a href={"tel:" + phone} onClick={() => hit("calls")} className="lc-btn">
            اتصل بالمعلن
          </a>
        </>
      )}
    </article>
  );
}
export function Carousel({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || el.children.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let i = 0;
    const t = setInterval(() => {
      if (!document.hidden && !el.matches(":hover,:focus-within")) {
        i = (i + 1) % el.children.length;
        el.scrollTo({ left: -i * el.clientWidth, behavior: "smooth" });
      }
    }, 6500);
    return () => clearInterval(t);
  }, []);
  return (
    <div ref={ref} className="flex snap-x snap-mandatory overflow-x-auto [&>*]:w-full [&>*]:shrink-0 [&>*]:snap-start">
      {children}
    </div>
  );
}
export function Upload({ name, label, multi = false }: { name: string; label: string; multi?: boolean }) {
  return (
    <label>
      {label}
      <input type="file" accept="image/jpeg,image/png,image/webp" required={!multi} name={name} multiple={multi}
      onChange={(e) => {
        const files = Array.from(e.currentTarget.files ?? []);
        const invalid = files.length > 3 || files.some(file => file.size > 1600000) || files.reduce((sum,file)=>sum+file.size,0)>3500000;
        e.currentTarget.setCustomValidity(invalid ? "اختار حتى ٣ صور، بحد ١٫٦ ميجا للصورة و٣٫٥ ميجا للمجموع." : "");
        if (invalid) e.currentTarget.reportValidity();
      }} />
      <small>JPG / PNG / WebP • حتى ١٫٦ ميجا للصورة{multi ? "، ٣ صور بحد إجمالي ٣٫٥ ميجا" : ""}</small>
    </label>
  );
}
