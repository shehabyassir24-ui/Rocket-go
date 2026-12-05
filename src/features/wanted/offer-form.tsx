"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/states";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/form-state";
import { submitOfferAction, withdrawOfferAction } from "./actions";

const PREP = [
  [30, "نص ساعة"],
  [60, "ساعة"],
  [120, "ساعتين"],
  [240, "4 ساعات"],
  [1440, "يوم"],
  [2880, "يومين"],
  [4320, "3 أيام"],
  [10080, "أسبوع"],
] as const;

export function OfferForm({ requestId, current, defaultPrep }: { requestId: string; current: { priceCents: number; deliveryFeeCents: number; prepMinutes: number; note: string | null; status: string } | null; defaultPrep: number | null }) {
  const [state, action, pending] = useActionState(submitOfferAction, {} as FormState);
  const [wState, withdraw, withdrawing] = useActionState(withdrawOfferAction, {} as FormState);
  const errors = state.fieldErrors ?? {};
  const live = current?.status === "PENDING";
  const prep = current?.prepMinutes ?? (defaultPrep && defaultPrep >= 30 ? Math.min(...PREP.map(([m]) => m).filter((m) => m >= defaultPrep), 10080) : 60);
  return (
    <div className="flex flex-col gap-3">
      {/* Re-mount with the saved offer as defaults after each save (an uncontrolled form would reset to the old ones). */}
      <form key={current ? `${current.priceCents}-${current.deliveryFeeCents}-${current.prepMinutes}-${current.status}` : "new"} action={action} className="flex flex-col gap-3">
        <input type="hidden" name="requestId" value={requestId} />
        {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
        {state.message ? <Notice tone="success">{state.message}</Notice> : null}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="السعر (جنيه)" name="priceEgp" type="number" min={1} step="0.5" required inputMode="decimal" defaultValue={current ? current.priceCents / 100 : undefined} hint="للكمية كلها" error={errors.priceEgp} />
          <Field label="التوصيل (جنيه)" name="deliveryFeeEgp" type="number" min={0} max={1000} step="0.5" inputMode="decimal" defaultValue={current ? current.deliveryFeeCents / 100 : 0} hint="0 = توصيل مجاني" error={errors.deliveryFeeEgp} />
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            هتكون جاهزة خلال
            <select name="prepMinutes" defaultValue={String(prep)} className="h-11 w-full rounded-control border border-line bg-surface px-3 text-base">
              {PREP.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
            </select>
            {errors.prepMinutes ? <span className="text-xs text-danger-ink">{errors.prepMinutes}</span> : null}
          </label>
        </div>
        <Textarea label="ملاحظة للعميل (اختياري)" name="note" rows={2} maxLength={300} defaultValue={current?.note ?? ""} placeholder="أصلي ولا بديل، الضمان، الحالة، الماركة..." error={errors.note} />
        <Button type="submit" loading={pending} className="w-full sm:w-fit">{live ? "عدّل عرضي" : current ? "ابعت عرض جديد" : "ابعت عرضي للعميل"}</Button>
      </form>
      {live ? (
        <form action={withdraw}>
          <input type="hidden" name="requestId" value={requestId} />
          <Button type="submit" variant="ghost" size="sm" loading={withdrawing}>اسحب عرضي</Button>
          {wState.error ? <p className="text-xs text-danger-ink">{wState.error}</p> : null}
        </form>
      ) : null}
    </div>
  );
}
