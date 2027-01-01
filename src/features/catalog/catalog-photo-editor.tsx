"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { preparePhoto } from "@/lib/uploads/prepare-photo";
import { PHOTO_PRESETS, type PhotoKind } from "@/lib/uploads/catalog-photo";

type Draft = { file: File; originalBytes: number; generated: boolean };
const messages: Record<number, string> = {
  403: "ليس لديك صلاحية لتنفيذ العملية.", 404: "العنصر غير موجود.", 409: "لا يمكن التعديل في الحالة الحالية.",
  413: "الملف أكبر من الحجم المسموح.", 415: "الصورة غير صالحة.", 429: "وصلنا للحد اليومي لتوليد الصور. جرّب بكرة أو ارفع صورة من جهازك.",
  502: "تعذر إنشاء الصورة. يمكنك رفع صورة حقيقية.", 503: "خدمة إنشاء الصور غير مفعّلة حاليًا.",
};
const kb = (size: number) => `${Math.max(1, Math.round(size / 1024))} كيلوبايت`;

export function CatalogPhotoEditor({ kind, productId, uploadUrl, previewUrl, hasImage, canEdit = true, ai }: {
  kind: PhotoKind; productId?: string; uploadUrl: string; previewUrl: string; hasImage: boolean; canEdit?: boolean; ai?: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [saved, setSaved] = useState(hasImage);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (!draft) { setPreview(null); return; }
    const url = URL.createObjectURL(draft.file); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [draft]);

  async function pick(file?: File) {
    if (!file) return;
    setStatus(null); setDraft(null); setBusy("جاري ضغط الصورة وتجهيز المعاينة…");
    try { setDraft({ file: await preparePhoto(file, kind), originalBytes: file.size, generated: false }); }
    catch (e) { setStatus({ ok: false, text: e instanceof Error ? e.message : "تعذر قراءة الصورة." }); }
    finally { setBusy(""); }
  }

  async function generate() {
    setStatus(null); setBusy("جاري تصميم الصورة بالذكاء الاصطناعي…");
    try {
      const res = await fetch("/api/v1/merchant/catalog/photo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, productId, consent }) });
      if (!res.ok) throw new Error(messages[res.status] ?? "تعذر إنشاء الصورة.");
      const blob = await res.blob();
      setDraft({ file: new File([blob], "illustration.webp", { type: blob.type }), originalBytes: blob.size, generated: true });
    } catch (e) { setStatus({ ok: false, text: e instanceof Error ? e.message : "تعذر إنشاء الصورة." }); }
    finally { setBusy(""); }
  }

  async function save() {
    if (!draft) return;
    setStatus(null); setBusy("جاري حفظ الصورة…");
    try {
      const body = new FormData(); body.set("file", draft.file);
      const res = await fetch(uploadUrl, { method: "POST", body });
      if (!res.ok) throw new Error(messages[res.status] ?? "تعذر رفع الصورة.");
      setVersion(v => v + 1); setSaved(true); setDraft(null);
      setStatus({ ok: true, text: "تم حفظ الصورة وتجهيزها للعرض على الكروت." });
      router.refresh();
    } catch (e) { setStatus({ ok: false, text: e instanceof Error ? e.message : "تعذر رفع الصورة." }); }
    finally { setBusy(""); }
  }

  const src = preview ?? (saved ? `${previewUrl}?v=${version}` : null);
  const preset = PHOTO_PRESETS[kind];
  return <section className="flex flex-col gap-3">
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-start">
      <div className="flex flex-col gap-2">
        <div className={`relative flex w-full items-center justify-center overflow-hidden rounded-card border border-line bg-white ${kind === "shop" ? "aspect-video" : "aspect-square"}`}>
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} width={preset.width} height={preset.height} decoding="async" alt="معاينة الصورة على الكارت" className="size-full object-contain" />
          ) : <span className="flex flex-col items-center gap-2 text-sm text-ink-muted"><Icon name="image" className="size-10" />بدون صورة</span>}
        </div>
        <div className="flex items-center justify-between gap-2 text-xs text-ink-muted"><span>{preset.width} × {preset.height} px</span><span>{draft ? "معاينة قبل الحفظ" : "معاينة الكارت"}</span></div>
      </div>
      <div className="flex flex-col gap-3">
        {canEdit && <>
          <label className="flex cursor-pointer items-center gap-3 rounded-card border border-dashed border-line-strong p-4 hover:bg-canvas has-[:disabled]:opacity-60">
            <Icon name="upload" className="size-6 shrink-0 text-brand" />
            <span className="text-sm"><span className="block font-bold">رفع صورة</span><span className="text-xs text-ink-muted">JPG / PNG / WebP · حتى 25MB قبل الضغط</span></span>
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={!!busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; void pick(file); }} className="sr-only" />
          </label>
          {ai !== undefined && <div className="flex flex-col gap-2 rounded-control border border-line p-3">
            <p className="font-bold text-sm">تصميم بالذكاء الاصطناعي</p>
            {ai ? <>
              <p className="text-xs text-ink-muted">صورة توضيحية فقط، وليست تصويرًا حقيقيًا. يمكنك مراجعتها قبل نشرها.</p>
              <label className="flex items-start gap-2 text-xs text-ink-muted"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={!!busy} />أوافق على إرسال اسم المنتج ووصفه أو نوع النشاط لخدمة التصميم. لا أضع في الوصف بيانات شخصية أو سرية.</label>
              <button type="button" disabled={!consent || !!busy} onClick={() => void generate()} className="rounded-control bg-navy-900 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">إنشاء صورة AI</button>
            </> : <p className="text-xs text-ink-muted">يتاح بعد اعتماد النشاط وتفعيل خدمة التصميم. رفع الصور وضغطها متاح الآن.</p>}
          </div>}
          {draft && <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold text-ink-muted">{draft.generated ? "صورة توضيحية مولّدة · " : `قبل التجهيز: ${kb(draft.originalBytes)} · `}بعد التجهيز: {kb(draft.file.size)}</p>
            <div className="flex gap-2"><button type="button" disabled={!!busy} onClick={() => void save()} className="flex-1 rounded-control bg-accent px-3 py-2 text-sm font-bold text-navy-950 disabled:opacity-50">اعتماد وحفظ</button><button type="button" disabled={!!busy} onClick={() => setDraft(null)} className="rounded-control border border-line px-3 py-2 text-sm">إلغاء</button></div>
          </div>}
        </>}
        {busy && <p role="status" className="text-sm font-semibold text-brand">{busy}</p>}
        {status && <p role="status" className={`text-sm font-semibold ${status.ok ? "text-success-ink" : "text-danger-ink"}`}>{status.text}</p>}
      </div>
    </div>
    <p className="text-xs text-ink-muted">الصورة المحفوظة WebP محسّنة تلقائيًا، بحد أقصى 180 كيلوبايت، مع الحفاظ على كامل محتواها.</p>
  </section>;
}
