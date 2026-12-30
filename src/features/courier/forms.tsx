"use client";
import { useActionState } from "react";
import { LocationPicker } from "@/features/shared/location-picker";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/states";
import { formatEgp } from "@/lib/money";
import { newTripAction, tripResponseAction, adminTripAction } from "./actions";
import type { FormState } from "@/lib/form-state";
import type { CourierStatus } from "@prisma/client";

function Feedback({ state }: { state: FormState }) {
  return state.error ? <Notice tone="danger">{state.error}</Notice> : state.message ? <Notice tone="success">{state.message}</Notice> : null;
}
export function TripForm() {
  const [state, action, pending] = useActionState(newTripAction, {});
  return <form action={action} className="flex flex-col gap-4">
    <Field label="عنوان الاستلام بالتفصيل" name="pickup" required minLength={5} maxLength={200} />
    <LocationPicker label="موقع الاستلام" prefix="pickup" />
    <Field label="عنوان التسليم بالتفصيل" name="dropoff" required minLength={5} maxLength={200} />
    <LocationPicker label="موقع التسليم" prefix="dropoff" />
    <Field label="إيه اللي هيتنقل؟" name="detail" required minLength={3} maxLength={300} placeholder="مظروف، مشتريات، طرد صغير..." />
    <p className="text-xs text-ink-muted">هنراجع المسافة والتغطية ونبعتلك سعر المشوار قبل ما توافق. لا يُقبل نقل مواد خطرة أو ممنوعة. الدفع لرسوم المشوار نقدًا عند التسليم بعد تأكيد السعر. لا يشمل شراء المنتجات أو تحصيل ثمن البضاعة.</p>
    <Feedback state={state} /><Button type="submit" loading={pending}>اطلب عرض سعر</Button>
  </form>;
}
export function ResponseForm({ id, status, price }: { id: string; status: CourierStatus; price: number | null }) {
  const [state, action, pending] = useActionState(tripResponseAction, {});
  if (status !== "REQUESTED" && status !== "QUOTED") return null;
  return <form action={action} className="flex flex-col gap-2">
    <input type="hidden" name="id" value={id} /><input type="hidden" name="price" value={price ?? ""} />
    {status === "QUOTED" && <p className="text-sm font-bold">السعر النهائي للمشوار {formatEgp(price!)} عند التسليم.</p>}
    <div className="flex flex-wrap gap-2">
      {status === "QUOTED" && <Button type="submit" name="op" value="accept" loading={pending}>وافق على السعر</Button>}
      <Button type="submit" name="op" value="cancel" disabled={pending} variant="outline">إلغاء الطلب</Button>
    </div><Feedback state={state} />
  </form>;
}
export function ManageTripForm({ id, status }: { id: string; status: CourierStatus }) {
  const [state, action, pending] = useActionState(adminTripAction, {});
  if (status === "DELIVERED" || status === "CANCELLED") return null;
  const cancel = status !== "PICKED_UP";
  return <div className="space-y-3">
    {status !== "QUOTED" && <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      {status === "REQUESTED" && <>
        <input type="hidden" name="op" value="quote" />
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="السعر النهائي بالجنيه" type="number" min={10} max={10000} step=".5" name="price" required />
          <Field label="مستحق المندوب بالجنيه" type="number" min={0} max={10000} step=".5" name="rider" required />
        </div>
        <Button type="submit" loading={pending}>ابعت السعر للعميل</Button>
      </>}
      {status === "ACCEPTED" && <>
        <input type="hidden" name="op" value="assign" /><Field label="المندوب بعد تنسيق المشوار معه" name="driver" maxLength={80} required />
        <Button type="submit" loading={pending}>سجّل تعيين المندوب</Button>
      </>}
      {(status === "ASSIGNED" || status === "PICKED_UP") && <>
        <input type="hidden" name="op" value={status === "ASSIGNED" ? "pickup" : "deliver"} />
        <label className="flex items-center gap-2 text-sm"><input name="confirmed" type="checkbox" value="yes" required />{status === "ASSIGNED" ? "تأكدت إن المندوب استلم الطرد" : "تأكدت من التسليم وتحصيل السعر بالكامل"}</label>
        <Button type="submit" loading={pending}>{status === "ASSIGNED" ? "سجّل الاستلام" : "سجّل التسليم والتحصيل"}</Button>
      </>}
    </form>}
    {cancel && <form action={action} className="space-y-2 border-t border-line pt-2">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="cancel" />
      <label className="flex gap-2 items-center text-xs"><input name="confirmed" type="checkbox" value="yes" required />تأكدت من إلغاء المشوار وإبلاغ الأطراف المتأثرة</label>
      <Button type="submit" disabled={pending} variant="outline">إلغاء المشوار</Button>
    </form>}
    <Feedback state={state}/>
  </div>;
}
