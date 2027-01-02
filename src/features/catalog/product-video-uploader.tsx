"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { prepareVideo } from "@/lib/uploads/prepare-video";
import { Icon } from "@/components/ui/icon";

const formatSize = (n: number) => n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(2)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
const messages: Record<number, string> = { 401: "سجّل الدخول مرة أخرى.", 403: "ليس لديك صلاحية.", 404: "المنتج غير موجود.", 409: "تم تعديل الفيديو من مكان آخر. حدّث الصفحة.", 413: "الفيديو أكبر من 2 ميجابايت.", 415: "الفيديو المضغوط غير صالح. جرّب فيديو أقصر أو متصفحًا حديثًا.", 429: "وصلت لحد 20 محاولة رفع خلال 24 ساعة.", 503: "التخزين غير متاح مؤقتًا لحماية الحد المجاني. حاول لاحقًا." };
export function ProductVideoUploader({ productId, initialHasVideo, enabled }: { productId: string; initialHasVideo: boolean; enabled: boolean }) {
  const router = useRouter(); const controller = useRef<AbortController | null>(null);
  const [saved, setSaved] = useState(initialHasVideo); const [version, setVersion] = useState(0);
  const [draft, setDraft] = useState<{file: File; original: number} | null>(null); const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<"compress" | "save" | "remove" | null>(null); const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { if (!draft) { setPreview(null); return; } const url = URL.createObjectURL(draft.file); setPreview(url); return () => URL.revokeObjectURL(url); }, [draft]);
  useEffect(() => () => controller.current?.abort(), []);
  const endpoint = `/api/v1/merchant/products/${productId}/video`;
  async function pick(file?: File) {
    if (!file || busy || !enabled) return;
    setDraft(null); setStatus(null); setProgress(0); setBusy("compress"); const c = new AbortController(); controller.current = c;
    try { const compressed = await prepareVideo(file, setProgress, c.signal); if (!c.signal.aborted) setDraft({ file: compressed, original: file.size }); }
    catch (e) { if (!c.signal.aborted) setStatus({ ok: false, text: e instanceof Error ? e.message : "تعذر تجهيز الفيديو." }); }
    finally { if (controller.current === c) { controller.current = null; setBusy(null); } }
  }
  async function save() {
    if (!draft || busy || !enabled) return; setStatus(null); setBusy("save");
    try { const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": draft.file.type }, body: draft.file }); if (!res.ok) throw new Error(messages[res.status] ?? "تعذر رفع الفيديو."); setDraft(null); setSaved(true); setVersion(v => v + 1); setStatus({ ok: true, text: "تم حفظ الفيديو المضغوط وعرضه للعميل عند إتاحة المنتج." }); router.refresh(); }
    catch (e) { setStatus({ ok: false, text: e instanceof Error ? e.message : "تعذر رفع الفيديو." }); } finally { setBusy(null); }
  }
  async function remove() {
    if (busy || !saved) return; if (!window.confirm("إزالة الفيديو من صفحة المنتج؟")) return; setBusy("remove"); setStatus(null);
    try { const res = await fetch(endpoint, { method: "DELETE" }); if (!res.ok) throw new Error(messages[res.status] ?? "تعذر إزالة الفيديو."); setSaved(false); setDraft(null); setStatus({ ok: true, text: "تمت إزالة الفيديو من الكتالوج." }); router.refresh(); }
    catch (e) { setStatus({ ok: false, text: e instanceof Error ? e.message : "تعذر إزالة الفيديو." }); } finally { setBusy(null); }
  }
  const source = preview ?? (saved ? `${endpoint}?v=${version}` : null);
  return <section className="flex flex-col gap-3" aria-label="فيديو المنتج">
    <div className="aspect-video overflow-hidden rounded-card border border-line bg-navy-950 flex items-center justify-center">
      {source ? <video key={source} aria-label="معاينة فيديو المنتج" src={source} controls playsInline muted preload={preview ? "metadata" : "none"} className="size-full object-contain" /> : <span className="text-sm text-white/80">بدون فيديو</span>}
    </div>
    {enabled ? <label className="flex cursor-pointer items-center gap-3 rounded-card border border-dashed border-line-strong p-4 hover:bg-canvas has-[:disabled]:opacity-60">
      <Icon name="upload" className="size-6 shrink-0 text-brand"/><span><span className="block text-sm font-bold">اختيار فيديو للمنتج</span><span className="text-xs text-ink-muted">MP4 / WebM · حتى 15 ثانية و75 MB قبل الضغط</span></span>
      <input aria-label="اختيار فيديو للمنتج" type="file" accept="video/mp4,video/webm,video/quicktime" disabled={!!busy} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";void pick(file);}} className="sr-only" />
    </label> : <p className="text-sm text-ink-muted">رفع الفيديو يتاح عند تشغيل التخزين الخاص R2.</p>}
    {busy === "compress" && <div className="flex flex-col gap-2"><p role="status" className="text-sm font-semibold text-brand">جاري ضغط الفيديو على جهازك… {progress}%</p><progress aria-label="تقدم ضغط الفيديو" max={100} value={progress} className="w-full"/><button type="button" onClick={()=>controller.current?.abort()} className="rounded-control border border-line px-3 py-2 text-sm">إلغاء الضغط</button></div>}
    {draft && <div className="flex flex-col gap-2"><p className="text-xs font-semibold text-ink-muted">قبل الضغط: {formatSize(draft.original)} · بعد الضغط: {formatSize(draft.file.size)}</p><div className="flex gap-2"><button type="button" disabled={!!busy} onClick={()=>void save()} className="flex-1 rounded-control bg-accent px-3 py-2 text-sm font-bold text-navy-950 disabled:opacity-50">اعتماد وحفظ الفيديو</button><button type="button" disabled={!!busy} onClick={()=>setDraft(null)} className="rounded-control border border-line px-3 py-2 text-sm">إلغاء الفيديو</button></div></div>}
    {saved && !draft && <button type="button" disabled={!!busy} onClick={()=>void remove()} className="self-start rounded-control border border-line px-3 py-2 text-sm font-bold text-danger-ink disabled:opacity-50">إزالة الفيديو</button>}
    {busy === "save" && <p role="status" className="text-sm text-brand">جاري رفع الفيديو المضغوط…</p>}
    {status && <p role="status" className={`text-sm font-semibold ${status.ok ? "text-success-ink" : "text-danger-ink"}`}>{status.text}</p>}
    <p className="text-xs text-ink-muted">فيديو واحد للمنتج، بدون صوت، حتى 480 بكسل و2 MB. الأصل لا يغادر جهازك. لن يبدأ العرض تلقائيًا.</p>
  </section>;
}
