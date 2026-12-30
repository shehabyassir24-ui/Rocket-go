"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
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
export function Duration({ daily, packs }: { daily: number; packs: number[] }) {
  const [days, set] = useState(1);
  const cost = packs[[3, 7, 15, 30].indexOf(days)] ?? days * daily;
  return (
    <>
      <label>
        المدة
        <select name="days" value={days} onChange={(e) => set(+e.target.value)}>
          {[1, 2, 3, 7, 15, 30].map((n) => (
            <option key={n} value={n}>
              {n} {n === 1 || n > 10 ? "يوم" : "أيام"}
            </option>
          ))}
        </select>
      </label>
      <input type="hidden" name="cost" value={cost} />
      <strong aria-live="polite">الإجمالي {cost / 100} ج.م</strong>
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
  compact = false,
}: {
  id: string;
  image: string;
  title: string;
  phone: string;
  detail: string;
  end: number;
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
      <Link onClick={() => hit("clicks")} href={"/ads?show=" + id} className="block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          alt={title}
          className={compact ? "w-full h-40 rounded-xl object-contain bg-surface-muted" : "w-full max-h-80 rounded-xl object-contain"}
          src={"/local/media?id=" + image}
        />
        <div className="mt-3 flex items-center gap-3">
          <small className="lc-pill">مموّل</small>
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
