"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";

const MESSAGES: Record<number, string> = {
  415: "الملف ليس صورة صالحة (JPG أو PNG أو WebP).",
  413: "الصورة أكبر من 5 ميجابايت.",
  409: "لا يمكن تغيير الصورة والنشاط في حالته الحالية.",
  404: "احفظ بيانات النشاط أولاً، ثم أضف الصورة.",
  429: "محاولات كثيرة. حاول بعد قليل.",
};

/**
 * The merchant's own shop picture (logo or storefront). Shows a preview right away, uploads to the owner-only endpoint
 * (not a server action: those cap the body at 1 MB), and tells the merchant where it appears.
 */
export function ShopPicture({ hasImage, canEdit }: { hasImage: boolean; canEdit: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [version, setVersion] = useState(hasImage ? 0 : -1);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  async function upload(file: File | undefined) {
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    setBusy(true);
    setStatus(null);
    try {
      const body = new FormData();
      body.set("file", file);
      const res = await fetch("/api/v1/merchant/shop/image", { method: "POST", body });
      if (res.ok) {
        setVersion((v) => v + 1);
        setStatus({ ok: true, text: "تم حفظ الصورة. هتظهر للعملاء في صفحة نشاطك وكارت النشاط." });
      } else {
        setPreview(null);
        setStatus({ ok: false, text: MESSAGES[res.status] ?? "تعذر رفع الصورة. حاول لاحقاً." });
      }
    } catch {
      setPreview(null);
      setStatus({ ok: false, text: "تعذر رفع الصورة. تأكد من الإنترنت وحاول تاني." });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const src = preview ?? (version >= 0 ? `/api/v1/merchant/shop/image?v=${version}` : null);
  return (
    <section aria-labelledby="pic-title" className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="relative size-32 shrink-0 overflow-hidden rounded-card border border-line bg-navy-900">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="صورة النشاط" className="size-full object-cover" />
        ) : (
          <span className="flex size-full flex-col items-center justify-center gap-1 text-xs text-silver"><Icon name="image" className="size-8 text-accent" />بدون صورة</span>
        )}
        {busy ? <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-xs font-bold text-white">جاري الرفع…</span> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <h2 id="pic-title" className="font-bold">صورة النشاط</h2>
        <p className="text-sm text-ink-muted">لوجو المحل أو صورة الواجهة. تظهر في صفحة نشاطك وفي كارت النشاط. JPG أو PNG أو WebP حتى 5 ميجابايت، ويفضل مربعة.</p>
        {canEdit ? (
          <label className="btn-shine inline-flex w-fit cursor-pointer items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-bold text-navy-950 hover:bg-accent-hover has-[:disabled]:opacity-60 has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-accent">
            <Icon name="upload" className="size-4" />
            {version >= 0 || preview ? "تغيير الصورة" : "إضافة صورة"}
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => void upload(e.target.files?.[0])} className="sr-only" />
          </label>
        ) : null}
        {status ? <p role="status" className={`text-sm font-medium ${status.ok ? "text-success-ink" : "text-danger-ink"}`}>{status.text}</p> : null}
      </div>
    </section>
  );
}
