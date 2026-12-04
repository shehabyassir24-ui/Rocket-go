"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";

const fmt = (n: number) => new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 }).format(Math.max(0, Math.round(n)));

function Slider({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold">{label}</label>
        <span className="num text-lg font-bold">{fmt(value)} <span className="text-xs font-normal text-ink-muted">{unit}</span></span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-brand" />
    </div>
  );
}

/**
 * What a shop pays per month on Rocket (fixed subscription + a small fee per order, no commission) next to a platform
 * that takes a percentage of every order. The percentage is the shop owner's own number, not a claim about any company.
 */
export function SavingsCalculator({ feeEgp, basicMonthlyEgp, premiumMonthlyEgp }: { feeEgp: number; basicMonthlyEgp: number; premiumMonthlyEgp: number }) {
  const [orders, setOrders] = useState(15);
  const [avg, setAvg] = useState(150);
  const [pct, setPct] = useState(20);
  const [premium, setPremium] = useState(false);
  const monthlyOrders = orders * 30;
  const sales = monthlyOrders * avg;
  const commission = sales * (pct / 100);
  const rocket = (premium ? premiumMonthlyEgp : basicMonthlyEgp) + monthlyOrders * feeEgp;
  const saving = commission - rocket;

  return (
    <div className="grid gap-6 rounded-sheet border border-line bg-surface p-5 shadow-sm sm:p-8 lg:grid-cols-2">
      <div className="flex flex-col gap-5">
        <Slider label="طلبات في اليوم" value={orders} min={1} max={150} step={1} unit="طلب" onChange={setOrders} />
        <Slider label="متوسط قيمة الطلب" value={avg} min={20} max={1000} step={10} unit="جنيه" onChange={setAvg} />
        <Slider label="العمولة اللي بتدفعها في منصة تانية" value={pct} min={5} max={35} step={1} unit="٪" onChange={setPct} />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">باقتك على Rocket</legend>
          <div className="grid grid-cols-2 gap-2">
            {[
              { v: false, t: "الأساسية", p: basicMonthlyEgp },
              { v: true, t: "المميزة", p: premiumMonthlyEgp },
            ].map((o) => (
              <button key={o.t} type="button" aria-pressed={premium === o.v} onClick={() => setPremium(o.v)} className={cn("rounded-control border px-3 py-2 text-sm font-bold", premium === o.v ? "border-brand bg-brand-soft" : "border-line hover:border-brand/60")}>
                {o.t} <span className="num font-normal text-ink-muted">({fmt(o.p)} ج/شهر)</span>
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="flex flex-col justify-between gap-4 rounded-card bg-navy-950 p-5 text-white sm:p-6">
        <p className="text-sm text-silver">مبيعاتك في الشهر حوالي <span className="num font-bold text-white">{fmt(sales)}</span> جنيه من <span className="num font-bold text-white">{fmt(monthlyOrders)}</span> طلب</p>
        <dl className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 rounded-control bg-white/5 px-4 py-3">
            <dt className="text-sm">منصة بعمولة <span className="num">{fmt(pct)}٪</span></dt>
            <dd className="num text-xl font-bold text-danger-soft line-through decoration-2">{fmt(commission)} ج</dd>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-control bg-white/5 px-4 py-3">
            <dt className="text-sm">Rocket: اشتراك + <span className="num">{fmt(feeEgp)}</span> ج للطلب</dt>
            <dd className="num text-xl font-bold">{fmt(rocket)} ج</dd>
          </div>
        </dl>
        <div className="rounded-card bg-accent p-4 text-navy-950" aria-live="polite">
          {saving > 0 ? (
            <>
              <p className="text-sm font-bold">هتوفّر في الشهر حوالي</p>
              <p className="num text-4xl font-extrabold">{fmt(saving)} <span className="text-lg">جنيه</span></p>
              <p className="num text-sm font-semibold">يعني حوالي {fmt(saving * 12)} جنيه في السنة</p>
            </>
          ) : (
            <p className="text-sm font-bold">بالأرقام دي التكلفة متقاربة. مع زيادة طلباتك الفرق بيكبر لصالحك، لأن Rocket مبياخدش نسبة من مبيعاتك.</p>
          )}
        </div>
        <p className="text-[11px] leading-5 text-silver">حساب تقريبي بالأرقام اللي اخترتها. أول شهر على Rocket مجاني.</p>
      </div>
    </div>
  );
}
