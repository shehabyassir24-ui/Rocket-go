"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { Notice } from "@/components/ui/states";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";
import type { FormState } from "@/lib/form-state";
import { SUGGESTION_KIND_INFO, SUGGESTION_KINDS, type SuggestionKindCode } from "@/lib/suggestions";
import { submitSuggestionAction } from "./actions";

const idle: FormState = {};

/** Pick the kind of idea first; the form below adapts to it ("add a shop" asks for the shop's details). */
export function SuggestionForm({ audience }: { audience: "CUSTOMER" | "MERCHANT" }) {
  const [state, action, pending] = useActionState(submitSuggestionAction, idle);
  const [kind, setKind] = useState<SuggestionKindCode>(audience === "MERCHANT" ? "IMPROVEMENT" : "ADD_SHOP");
  const [details, setDetails] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.message) {
      formRef.current?.reset();
      setDetails("");
    }
  }, [state]);

  const placeholders: Record<SuggestionKindCode, { title: string; details: string }> = {
    ADD_SHOP: { title: "", details: audience === "MERCHANT" ? "ليه شايف إن المحل ده هيفيد عملاء المنطقة؟" : "بتحب تطلب منه إيه؟ (اختياري)" },
    FEATURE: { title: audience === "MERCHANT" ? "مثال: طباعة الطلب في فاتورة" : "مثال: أقدر أجدول طلب لبكره", details: "اشرح الفكرة، وهتفيدك في إيه بالظبط." },
    IMPROVEMENT: { title: audience === "MERCHANT" ? "مثال: أعدّل أسعار كذا منتج مرة واحدة" : "مثال: الدفع ياخد خطوات أقل", details: "إيه اللي بيضايقك دلوقتي؟ وتحب يبقى إزاي؟" },
    OTHER: { title: "عنوان قصير لفكرتك", details: "اكتب اللي في بالك." },
  };

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">نوع الاقتراح</legend>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {SUGGESTION_KINDS.map((k) => {
            const info = SUGGESTION_KIND_INFO[k];
            const label = k === "ADD_SHOP" && audience === "MERCHANT" ? "رشّح محل" : info.label;
            return (
              <label
                key={k}
                className={cn(
                  "flex cursor-pointer flex-col gap-1.5 rounded-card border p-3 transition-colors",
                  kind === k ? "border-brand bg-brand-soft/60 ring-2 ring-brand/30" : "border-line bg-surface hover:border-brand/60",
                )}
              >
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
                <span className={cn("flex size-9 items-center justify-center rounded-control", kind === k ? "bg-brand text-white" : "bg-canvas text-ink")}>
                  <Icon name={info.icon} className="size-5" />
                </span>
                <span className="font-bold">{label}</span>
                <span className="text-xs leading-5 text-ink-muted">{info.hint}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {kind === "ADD_SHOP" ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="اسم المحل" name="shopName" required maxLength={80} placeholder="مثال: حلواني السعادة" error={errors.shopName} />
          <Field label="المنطقة (اختياري)" name="shopArea" maxLength={80} placeholder="مثال: شارع الجيش" error={errors.shopArea} />
          <Field label="رقم المحل (اختياري)" name="shopPhone" type="tel" inputMode="tel" dir="ltr" placeholder="01xxxxxxxxx" error={errors.shopPhone} />
        </div>
      ) : (
        <Field key={kind} label="عنوان الاقتراح" name="title" required minLength={3} maxLength={100} placeholder={placeholders[kind].title} error={errors.title} />
      )}

      <div className="flex flex-col gap-1">
        <Textarea
          label={kind === "ADD_SHOP" ? "ملاحظات (اختياري)" : "التفاصيل"}
          name="details"
          rows={4}
          maxLength={1000}
          required={kind !== "ADD_SHOP"}
          placeholder={placeholders[kind].details}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          error={errors.details}
        />
        <span className="num self-end text-xs text-ink-muted">{details.length} / 1000</span>
      </div>

      {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
      {state.message ? <Notice tone="success">{state.message}</Notice> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" loading={pending}>ابعت الاقتراح</Button>
        <p className="text-xs text-ink-muted">بنقرأ كل اقتراح بنفسنا، وهيوصلك إشعار لما نرد.</p>
      </div>
    </form>
  );
}
