"use client";
import { useActionState } from "react";
import type { RepairStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { LocationPicker } from "@/features/shared/location-picker";
import { formatEgp } from "@/lib/money";
import type { FormState } from "@/lib/form-state";
import { newRepairAction, repairUpdateAction, repairReturnAction, repairVisibilityAction } from "./actions";

function Feedback({ state }: { state: FormState }) {
  return state.error ? <p role="alert" className="rounded-control bg-danger-soft p-3 text-sm text-danger-ink">{state.error}</p> : state.message ? <p role="status" className="rounded-control bg-success-soft p-3 text-sm text-success-ink">{state.message}</p> : null;
}
export function RepairRequestForm({ shopId }: { shopId: string }) {
  const [state, action, busy] = useActionState(newRepairAction, {});
  return <form action={action} className="space-y-4">
    <input type="hidden" name="shopId" value={shopId} />
    <Field name="device" label="نوع الجهاز والموديل" placeholder="مثلاً Samsung A55" required maxLength={100} />
    <Textarea name="issue" label="العطل المطلوب فحصه" required rows={4} maxLength={1000} hint="متكتبش كلمة السر أو رمز قفل الجهاز أو بيانات شخصية." />
    <Field name="deviceValue" label="قيمة الجهاز التقديرية (جنيه، اختياري)" type="number" min={0} max={1000000} step="0.01" hint="للتوثيق فقط، مش المبلغ المطلوب دفعه." />
    <Feedback state={state} />
    <Button type="submit" loading={busy} className="w-full">إرسال طلب صيانة</Button>
  </form>;
}

export function RepairVisibilityForm({ enabled }: { enabled: boolean }) {
  const [state, action, busy] = useActionState(repairVisibilityAction, {});
  return <form action={action} className="space-y-3">
    <input type="hidden" name="enabled" value={enabled ? "no" : "yes"} />
    <p className="text-sm text-ink-muted">محلك يقدر يظهر في المبيعات والصيانة مع بعض. إيقاف استقبال الطلبات الجديدة لا يلغي الأجهزة الموجودة.</p>
    <Button type="submit" loading={busy} variant="outline">{enabled ? "إيقاف استقبال صيانة جديدة" : "فعّل قسم الصيانة للمتجر"}</Button>
    <Feedback state={state} />
  </form>;
}
type TicketProps = { id: string; status: RepairStatus; cost: number | null; date: string; diagnosis: string; revision: string; deliveryActive: boolean };
export function MerchantRepairForm({ ticket: t }: { ticket: TicketProps }) {
  const [state, action, busy] = useActionState(repairUpdateAction, {});
  const op = t.status === "REQUESTED" ? "receive" : t.status === "RECEIVED" || t.status === "QUOTED" ? "quote" : t.status === "APPROVED" ? "start" : t.status === "IN_REPAIR" || t.status === "RETURN_REQUESTED" ? "ready" : t.status === "READY" && !t.deliveryActive ? "return" : null;
  if (!op) return null;
  const labels = { receive: "تأكيد الاستلام الفعلي", quote: "إرسال عرض السعر والموعد", start: "بدء الصيانة", ready: "تأكيد جاهزية الجهاز", return: "تأكيد تسليم الجهاز يدويًا" };
  return <div className="space-y-3 border-t border-line pt-3">
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={t.id} /><input type="hidden" name="op" value={op} />
      {op === "receive" && <Textarea name="condition" label="حالة الجهاز والملحقات عند الاستلام" required maxLength={1000} rows={3} hint="اكتب الحالة الخارجية والملحقات من غير كلمة السر أو رمز القفل." />}
      {op === "quote" && <>
        <Textarea name="diagnosis" label="التشخيص والأعمال المقترحة" maxLength={1500} required rows={3} defaultValue={t.diagnosis} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field name="price" label="تكلفة الصيانة (جنيه)" type="number" min={0} max={1000000} step="0.01" defaultValue={t.cost === null ? "" : (t.cost/100).toFixed(2)} required />
          <Field name="date" label="ميعاد الجاهزية المتوقع" type="date" defaultValue={t.date} required />
        </div>
      </>}
      {op === "ready" && <Textarea name="report" label="تقرير الصيانة النهائي" hint="اكتب ما تم إصلاحه أو تغييره ونتيجة الاختبار. لو العميل طلب إرجاع بدون إصلاح، وضّح ذلك." required maxLength={4000} rows={5} />}
      {op === "return" && <p className="text-sm text-ink-muted">اضغط فقط بعد تسليم الجهاز فعليًا للعميل. لو طلب توصيل، تابع المشوار بدل التسليم اليدوي.</p>}
      <Button type="submit" loading={busy}>{labels[op]}</Button>
      <Feedback state={state} />
    </form>
    {t.status === "REQUESTED" && <Decision id={t.id} op="cancel" label="رفض الطلب قبل الاستلام" />}
  </div>;
}
function Decision({ id, op, label, cost, revision }: { id: string; op: string; label: string; cost?: number | null; revision?: string }) {
  const [state, action, busy] = useActionState(repairUpdateAction, {});
  return <form action={action} className="space-y-2">
    <input type="hidden" name="id" value={id} /><input type="hidden" name="op" value={op} />
    {cost != null && <input type="hidden" name="expectedCost" value={cost} />}
    {revision && <input type="hidden" name="revision" value={revision} />}
    <Button type="submit" loading={busy} variant={op === "approve" ? "primary" : "outline"}>{label}</Button>
    <Feedback state={state} />
  </form>;
}
export function CustomerRepairForm({ ticket: t }: { ticket: TicketProps }) {
  if (t.status === "REQUESTED") return <Decision id={t.id} op="cancel" label="إلغاء الطلب قبل الاستلام" />;
  if (t.status === "QUOTED" || t.status === "RECEIVED") return <div className="flex flex-wrap gap-3">
    {t.status === "QUOTED" && t.cost !== null && <Decision id={t.id} op="approve" cost={t.cost} revision={t.revision} label={"أوافق على " + formatEgp(t.cost)} />}
    <Decision id={t.id} op="return_without_repair" label="طلب إرجاع بدون إصلاح" />
  </div>;
  if (t.status === "READY" && !t.deliveryActive) return <ReturnForm id={t.id} />;
  return null;
}
function ReturnForm({ id }: { id: string }) {
  const [state, action, busy] = useActionState(repairReturnAction, {});
  return <details className="rounded-control border border-line p-3">
    <summary className="cursor-pointer font-bold text-accent-deep">وصّل الجهاز لعنواني</summary>
    <form action={action} className="mt-3 space-y-3">
      <input type="hidden" name="id" value={id} />
      <Field name="dropoff" label="عنوان التسليم بالتفصيل" required maxLength={200} placeholder="المنطقة، الشارع، علامة مميزة" />
      <LocationPicker prefix="dropoff" label="مكان تسليم الجهاز" />
      <p className="text-sm text-ink-muted">روكيت هيراجع التغطية ويبعت لك سعر التوصيل لتوافق عليه. تكلفة الصيانة تُسوّى مع المحل منفصلة عن المشوار.</p>
      <Button loading={busy} type="submit">اطلب توصيل الجهاز</Button>
      <Feedback state={state} />
    </form>
  </details>;
}
