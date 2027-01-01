"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { Notice } from "@/components/ui/states";
import { Textarea } from "@/components/ui/textarea";
import { preparePhoto } from "@/lib/uploads/prepare-photo";
import { createWantedAction, type CreateState } from "./actions";

const idle: CreateState = {};
const select = "h-11 w-full rounded-control border border-line bg-surface px-3 text-base";

/** Name or photo of what the customer is looking for; the photo is uploaded right after the request is created. */
export function NewRequestForm({ types, addresses, initialTitle }: { types: { code: string; nameAr: string }[]; addresses: { id: string; label: string | null; line: string }[]; initialTitle?: string }) {
  const [state, action, pending] = useActionState(createWantedAction, idle);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const router = useRouter();
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!state.id) return;
    const id = state.id;
    if (!file) return router.push(`/account/wanted/${id}?new=1`);
    setUploading(true);
    const body = new FormData();
    body.set("file", file);
    fetch(`/api/v1/wanted/${id}/image`, { method: "POST", body })
      .then(response => router.push(`/account/wanted/${id}?new=1${response.ok ? "" : "&photo=failed"}`))
      .catch(() => router.push(`/account/wanted/${id}?new=1&photo=failed`)); // keep the saved request and visibly offer a retry
  }, [state.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <form action={action} className="flex flex-col gap-4">
      {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
      <Field label="بتدوّر على إيه؟" name="title" required minLength={3} maxLength={80} defaultValue={initialTitle} placeholder="مثال: فلتر زيت تويوتا كورولا 2016" error={errors.title} />
      <Textarea label="تفاصيل تساعد المحل (اختياري)" name="description" maxLength={500} rows={3} placeholder="الموديل، رقم القطعة، المقاس، اللون، أصلي ولا بديل..." error={errors.description} />

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">صورة (اختياري، بس بتفرق جداً)</span>
        <label className="flex cursor-pointer items-center gap-3 rounded-card border border-dashed border-line-strong p-3 hover:border-accent">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} width={80} height={80} alt="" className="size-20 rounded-control object-cover" />
          ) : (
            <span className="flex size-20 items-center justify-center rounded-control bg-canvas text-ink-muted"><Icon name="image" className="size-8" /></span>
          )}
          <span className="flex flex-col text-sm">
            <span className="font-bold">{preparing ? "بنجّهز الصورة..." : file ? "غيّر الصورة" : "صوّر الحاجة أو القطعة القديمة"}</span>
            <span className="text-ink-muted">JPG أو PNG أو WebP، لحد 25 ميجا قبل الضغط</span>
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="sr-only"
            disabled={preparing || pending || uploading}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              setPhotoError(null); setFile(null); setPreparing(true);
              try { setFile(await preparePhoto(f, "scan")); }
              catch (error) { setPhotoError(error instanceof Error ? error.message : "تعذر تجهيز الصورة."); }
              finally { setPreparing(false); }
            }}
          />
        </label>
        {photoError ? <p className="text-sm text-danger-ink">{photoError}</p> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="الكمية" name="quantity" type="number" min={1} max={100} defaultValue={1} error={errors.quantity} />
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          نوع المحل
          <select name="businessType" defaultValue="" className={select}>
            <option value="">أي محل عنده</option>
            {types.map((t) => <option key={t.code} value={t.code}>{t.nameAr}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          هيتوصل فين؟
          <select name="addressId" defaultValue={addresses[0]?.id ?? ""} className={select}>
            <option value="">هحدد بعدين</option>
            {addresses.map((a) => <option key={a.id} value={a.id}>{a.label || a.line}</option>)}
          </select>
        </label>
      </div>
      <p className="flex items-start gap-2 rounded-control bg-canvas p-3 text-xs leading-6 text-ink-muted">
        <Icon name="shield" className="mt-0.5 size-4 shrink-0" />
        طلبك هيظهر للمحلات وفي «قائمة المطلوب» من غير اسمك ولا رقمك ولا عنوانك، المنطقة بس علشان يحسبوا التوصيل. متكتبش أرقام تليفونات أو لينكات.
      </p>
      <Button type="submit" loading={pending || uploading || preparing} className="w-full sm:w-fit">
        <Icon name="send" className="size-4" /> انشر طلبي للمحلات
      </Button>
    </form>
  );
}
