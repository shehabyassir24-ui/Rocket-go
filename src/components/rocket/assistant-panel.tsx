"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import type { Answer } from "@/lib/assistant/knowledge";

type Turn = { question: string; answer?: Answer; error?: string };
const CUSTOMER = ["التوصيل بكام؟", "مش لاقي المنتج اللي عايزه", "الإعلان بكام؟", "عايز صنايعي"];
const MERCHANT = ["الاشتراك بكام؟", "إزاي أحلل المخزون والأرباح؟", "الإشعارات مش بتوصل"];
export function AssistantPanel({ onClose, merchant }: { onClose: () => void; merchant: boolean }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const active = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    input.current?.focus();
    return () => controller.current?.abort();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [turns, pending]);

  async function ask(value: string) {
    const question = value.trim();
    if (active.current || question.length < 2) return;
    active.current = true;
    setPending(true);
    setText("");
    const previous = turns.at(-1)?.question ?? "";
    setTurns(t => [...t, { question }]);
    const c = new AbortController();
    controller.current = c;
    const timeout = window.setTimeout(() => c.abort(), 12_000);
    try {
      const r = await fetch("/api/v1/assistant", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, previous }), signal: c.signal });
      if (!r.ok) throw new Error(r.status === 429 ? "وصلت لحد الأسئلة دلوقتي. جرّب بعد شوية." : "تعذر الاتصال بالمساعد. جرّب تاني.");
      const answer: Answer = await r.json();
      setTurns(t => [...t.slice(0, -1), { question, answer }]);
    } catch (e) {
      setTurns(t => [...t.slice(0, -1), { question, error: e instanceof Error && e.name !== "AbortError" ? e.message : "الاتصال أخد وقت طويل. جرّب تاني." }]);
    } finally {
      window.clearTimeout(timeout); active.current = false; setPending(false);
    }
  }
  return (
    <section role="dialog" aria-label="مساعد روكيت" className="rk-surface-in flex h-[min(34rem,75dvh)] w-[min(24rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
      <header className="flex items-center gap-3 bg-navy-950 p-3 text-white">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-navy-950"><Icon name="zap" /></span>
        <div className="min-w-0 flex-1"><h2 className="font-bold">مساعد روكيت</h2><p className="text-xs text-silver">دليلك لخدمات المنصة</p></div>
        <button className="grid size-9 place-items-center rounded-full hover:bg-white/10" aria-label="إغلاق" onClick={onClose}><Icon name="x" /></button>
      </header>
      <div ref={log} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 text-sm" aria-live="polite">
        <p className="max-w-[92%] rounded-2xl rounded-ss-none bg-canvas p-3 leading-7">أهلاً بيك! اسألني عن الطلبات، المحلات، الصنايعية أو أي خدمة على روكيت. هجاوبك من المعلومات المتاحة على الموقع.</p>
        {!turns.length && <div className="flex flex-wrap gap-2">{(merchant ? MERCHANT : CUSTOMER).map(q => <button key={q} type="button" onClick={() => ask(q)} className="rounded-full border border-line px-3 py-2 text-xs font-semibold hover:border-accent">{q}</button>)}</div>}
        {turns.map((t, i) => <div key={i} className="flex flex-col gap-2">
          <p className="max-w-[90%] self-end whitespace-pre-wrap break-words rounded-2xl rounded-se-none bg-brand-soft p-3 font-semibold">{t.question}</p>
          {t.answer && <div className="max-w-[95%] whitespace-pre-line break-words rounded-2xl rounded-ss-none bg-canvas p-3 leading-7">
            {t.answer.text}
            <div className="mt-2 flex flex-wrap gap-1.5">{t.answer.links.map(l => <Link key={l.href} href={l.href} onClick={onClose} className="rounded-control border border-accent/50 bg-surface px-2.5 py-1 text-xs font-bold text-accent-deep">{l.label}</Link>)}</div>
            <p className="mt-2 text-[11px] text-ink-muted">{t.answer.source === "ai" ? "فهم بالذكاء الاصطناعي · إجابة من دليل روكيت" : t.answer.source === "clarify" ? "محتاج توضيح" : "من دليل وبيانات روكيت"}</p>
          </div>}
          {t.error && <p className="text-xs text-danger" role="alert">{t.error}</p>}
        </div>)}
        {pending && <p className="w-fit rounded-2xl bg-canvas p-3 text-ink-muted" role="status">براجع سؤالك…</p>}
      </div>
      <form onSubmit={e => { e.preventDefault(); void ask(text); }} className="border-t border-line bg-surface p-3">
        <div className="flex gap-2">
          <input ref={input} value={text} onChange={e => setText(e.target.value)} maxLength={350} aria-label="اكتب سؤالك" placeholder="اكتب سؤالك هنا…" className="min-w-0 flex-1 rounded-control border border-line bg-canvas px-3 py-3 text-base" />
          <button type="submit" aria-label="إرسال" disabled={pending || text.trim().length < 2} className="grid size-12 shrink-0 place-items-center rounded-control bg-accent text-navy-950 disabled:opacity-50"><Icon name="send" flip /></button>
        </div>
        <p className="mt-2 text-[11px] text-ink-muted">متكتبش بيانات شخصية أو أكواد تحقق. قد يُستخدم نموذج لغوي لفهم السؤال.</p>
      </form>
    </section>
  );
}
