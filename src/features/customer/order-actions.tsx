"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { Notice } from "@/components/ui/states";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/form-state";
import { formatEgp } from "@/lib/money";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import { COMPLAINT_CATEGORIES, COMPLAINT_REPLY_HOURS } from "@/lib/complaint-categories";
import { cancelOrderAction, fileComplaintAction, payOrderAction, submitReviewAction } from "./actions";

export interface PayMethod {
  code: string;
  label: string;
  receiverNumber: string | null;
  /** True when the number is the shop's own (from its profile), not the platform's. */
  ownedByShop?: boolean;
}

const idle: FormState = {};

/** Transfer to the shop, then send the receipt and the transfer number. The shop confirms; this never marks anything paid. */
export function PayForm({ orderId, merchantName, amountCents, methods }: { orderId: string; merchantName: string; amountCents: number; methods: PayMethod[] }) {
  const [state, action, pending] = useActionState(payOrderAction, idle);
  const [method, setMethod] = useState(methods[0]?.code ?? "");
  const chosen = methods.find((m) => m.code === method);
  const errors = state.fieldErrors ?? {};
  if (methods.length === 0) return <Notice tone="warning">لا توجد وسيلة دفع مفعّلة حالياً. حاول لاحقاً.</Notice>;
  return (
    <form action={action} className="flex flex-col gap-3" aria-label={`إرسال إيصال ${merchantName}`}>
      <input type="hidden" name="orderId" value={orderId} />
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-1 text-sm font-semibold">وسيلة التحويل</legend>
        {methods.map((m) => (
          <label key={m.code} className="flex cursor-pointer items-center gap-2 rounded-control border border-line bg-surface px-3 py-2 text-sm font-semibold has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
            <input type="radio" name="method" value={m.code} checked={method === m.code} onChange={() => setMethod(m.code)} />
            {m.label}
          </label>
        ))}
      </fieldset>
      <p className="rounded-control bg-canvas p-3 text-sm">
        حوّل <strong className="num">{formatEgp(amountCents)}</strong> {chosen?.ownedByShop ? `لـ ${merchantName}` : "للنشاط"} عبر {chosen?.label ?? "الوسيلة المختارة"}
        {chosen?.receiverNumber ? (
          <>
            {" "}على: <strong className="ltr-isolate num select-all">{chosen.receiverNumber.replace(/^\+20/, "0")}</strong>
          </>
        ) : null}
        . متحوّلش لأي رقم غير الرقم اللي ظاهر هنا.
      </p>
      <Field label="رقم عملية التحويل" name="referenceNo" dir="ltr" required error={errors.referenceNo} />
      <FileUpload label="صورة إيصال هذا النشاط" name="receipt" required error={errors.receipt} />
      {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
      {state.message ? <Notice tone="success">{state.message}</Notice> : null}
      <Button type="submit" loading={pending}>إرسال الإيصال</Button>
    </form>
  );
}

/** Before the shop accepts, cancelling is immediate; after acceptance the customer can only ask the shop. */
export function CancelControl({ orderId, mode }: { orderId: string; mode: "direct" | "request" }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(cancelOrderAction, idle);
  if (!open) return <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setOpen(true)}>{mode === "request" ? "طلب إلغاء" : "إلغاء الطلب"}</Button>;
  return (
    <form action={action} className="flex flex-col gap-3 rounded-control border border-line p-3">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="mode" value={mode} />
      {mode === "request" ? <Notice tone="info">النشاط قبل طلبك بالفعل، لذلك سيُرسل له طلب إلغاء ويقرر هو. تُرد النجوم فقط إذا وافق.</Notice> : null}
      <Textarea label="سبب الإلغاء" name="reason" required error={state.fieldErrors?.reason} />
      {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
      {state.message ? <Notice tone="success">{state.message}</Notice> : null}
      <div className="flex gap-2">
        <Button type="submit" variant="danger" size="sm" loading={pending}>{mode === "request" ? "إرسال الطلب" : "تأكيد الإلغاء"}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>تراجع</Button>
      </div>
    </form>
  );
}

/** Complaint about this sub-order. The shop is told and an administrator reviews it. */
export function ComplaintForm({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(fileComplaintAction, idle);
  return (
    <details className="rounded-control border border-line p-3">
      <summary className="cursor-pointer text-sm font-semibold">في مشكلة في الطلب؟</summary>
      <form action={action} className="mt-3 flex flex-col gap-3">
        <input type="hidden" name="orderId" value={orderId} />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">إيه اللي حصل؟</legend>
          <div className="flex flex-wrap gap-2">
            {COMPLAINT_CATEGORIES.map((c, i) => (
              <label key={c.code} className="cursor-pointer rounded-full border border-line px-3 py-1.5 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent/15 has-[:checked]:font-bold">
                <input type="radio" name="category" value={c.code} defaultChecked={i === 0} className="sr-only" /> {c.label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="عنوان (اختياري)" name="subject" maxLength={100} />
        <Textarea label="التفاصيل" name="details" required minLength={3} maxLength={1000} rows={3} placeholder="مثلاً: ناقص علبة البيبسي" />
        <p className="text-xs text-ink-muted">بنرد على كل شكوى خلال {COMPLAINT_REPLY_HOURS} ساعة بالكتير، والرد بيوصلك هنا وفي الإشعارات.</p>
        {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
        {state.message ? <Notice tone="success">{state.message}</Notice> : null}
        <Button type="submit" variant="outline" loading={pending} className="w-fit">إرسال الشكوى</Button>
      </form>
    </details>
  );
}

const STAR_WORDS = ["", "سيئ", "مقبول", "جيد", "جيد جداً", "ممتاز"];

/** Rate the shop of a delivered sub-order: 1–5 stars and an optional comment. Saving again edits the same review. */
export function ReviewForm({ orderId, merchantName, initial }: { orderId: string; merchantName: string; initial?: { rating: number; comment: string | null; hidden: boolean } }) {
  const [state, action, pending] = useActionState(submitReviewAction, idle);
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const shown = hover || rating;
  return (
    <form action={action} className="flex flex-col gap-3 rounded-card border border-accent/30 bg-brand-soft/60 p-4">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="rating" value={rating || ""} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold">{initial ? "تقييمك لـ" : "قيّم"} {merchantName}</p>
        {initial?.hidden ? <span className="text-xs font-semibold text-ink-muted">أخفت الإدارة هذا التقييم من الصفحة العامة.</span> : null}
      </div>
      <fieldset className="flex items-center gap-3">
        <legend className="sr-only">عدد النجوم</legend>
        <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n} من 5`}
              aria-pressed={rating === n}
              onClick={() => setRating(n)}
              onMouseEnter={() => setHover(n)}
              className="rounded-md p-0.5"
            >
              <Icon name="star" className={cn("size-8 transition-transform", n <= shown ? "scale-110 fill-accent text-accent" : "fill-surface text-line-strong")} />
            </button>
          ))}
        </div>
        <span className="text-sm font-bold text-accent-deep">{STAR_WORDS[shown]}</span>
      </fieldset>
      <Textarea label="تعليقك (اختياري)" name="comment" maxLength={500} rows={3} defaultValue={initial?.comment ?? ""} />
      {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
      {state.message ? <Notice tone="success">{state.message}</Notice> : null}
      <Button type="submit" loading={pending} disabled={rating === 0} className="w-fit">{initial ? "تحديث التقييم" : "إرسال التقييم"}</Button>
    </form>
  );
}
