"use client";
import { useState } from "react";
import { formatEgp } from "@/lib/money";
import { estimateMonth } from "@/lib/revenue-model";

export function RevenueCalculator({ dailyAd, premiumAd, monthlyMerchant }: { dailyAd: number; premiumAd: number; monthlyMerchant: number }) {
  const [v, set] = useState({ orders: 15, merchantSubscriptions: 10, ordinaryDays: 20, premiumDays: 20, delivery: 15, rider: 12, other: 2, monthlyCosts: 1500 });
  const result = estimateMonth({ ...v, dailyAd, premiumAd, monthlyMerchant });
  const inputs = [
    ["orders", "طلبات التوصيل يوميًا"], ["merchantSubscriptions", "محلات بتدفع الاشتراك"], ["ordinaryDays", "أيام إعلان عادي مباعة في الشهر"], ["premiumDays", "أيام إعلان مميز مباعة في الشهر"],
    ["delivery", "متوسط رسم التوصيل بالجنيه"], ["rider", "متوسط مستحق المندوب للطلب"], ["other", "تكلفة متغيرة أخرى للطلب"], ["monthlyCosts", "مصروفات شهرية ثابتة"],
  ] as const;
  return <section className="rounded-card border border-line bg-surface p-4 sm:p-5">
    <h2 className="text-lg font-bold">احسب جدوى التشغيل</h2>
    <p className="mt-1 text-sm text-ink-muted">سيناريو افتراضي لـ 30 يوم. لا يدخل في الحساب أي مبيعات حقيقية أو ضريبة أو مرتجعات غير مدخلة في التكاليف.</p>
    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {inputs.map(([key, label]) => <label key={key} className="flex flex-col gap-1 text-sm font-semibold">{label}
        <input type="number" min="0" max="1000000" step={key === "delivery" || key === "rider" || key === "other" ? ".5" : "1"} inputMode="decimal" className="h-11 rounded-control border border-line bg-surface-muted px-3" value={v[key]} onChange={e => set(p => ({ ...p, [key]: Math.min(1_000_000, Math.max(0, Number(e.target.value) || 0)) }))} />
      </label>)}
    </div>
    <div className="mt-4 grid gap-3 sm:grid-cols-3" aria-live="polite">
      {[
        ["إيراد تقديري للتوصيل والإعلانات والاشتراكات", result.revenue],
        ["تكاليف تقديرية", result.cost],
        ["نتيجة التشغيل التقديرية قبل الضريبة", result.net],
      ].map(([label, value]) => <div key={label} className="rounded-control bg-surface-muted p-3">
        <p className="text-xs text-ink-muted">{label}</p><p className="mt-1 text-xl font-bold num">{formatEgp(Number(value))}</p>
      </div>)}
    </div>
    <p className="mt-3 text-sm font-semibold">هامش التوصيل للطلب في السيناريو ده: {formatEgp(result.perOrder)}. {result.perOrder <= 0 ? "راجع تسعير المناطق وتكلفة المندوب." : "تابع التكلفة الفعلية لكل مشوار."}</p>
    <p className="mt-2 text-xs text-ink-muted">استخدمنا سعر اليوم الفردي الحالي وأقل باقة اشتراك نشطة لمدة 30 يوم إن وجدت. الحجوزات المخفضة والباقات الأطول تختلف عن التقدير. بيع باقات الرصيد والعمولات غير محسوب هنا لتفادي تكرار الإيراد.</p>
  </section>;
}
