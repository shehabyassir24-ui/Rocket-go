"use client";
import { useState } from "react";

/** No video URL or network request until a shopper explicitly asks to watch. */
export function ProductVideo({ productId, revision, name }: { productId: string; revision?: string | null; name: string }) {
  const [opened, setOpened] = useState(false); const [error, setError] = useState(false);
  return <section className="flex flex-col gap-2" aria-label={`فيديو ${name}`}>
    {!opened ? <button type="button" onClick={()=>setOpened(true)} className="w-full rounded-control border border-line bg-surface px-4 py-3 text-sm font-bold text-brand">▶ مشاهدة فيديو المنتج</button> : <>
      {error ? <p role="status" className="text-sm text-ink-muted">الفيديو غير متاح حاليًا. حاول مرة أخرى لاحقًا.</p> : <video aria-label={`فيديو ${name}`} src={`/api/v1/products/${productId}/video${revision ? `?rev=${revision}` : ""}`} controls playsInline preload="none" muted onError={()=>setError(true)} className="aspect-video w-full rounded-card bg-navy-950 object-contain" />}
      <button type="button" onClick={()=>{setOpened(false);setError(false)}} className="self-start text-sm font-semibold text-ink-muted hover:underline">إغلاق الفيديو</button>
    </>}
  </section>;
}
