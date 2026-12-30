"use client";

import { useRef, useState, useTransition } from "react";
import { Icon } from "@/components/ui/icon";
import { askOpsAssistantAction } from "./actions";

interface Turn { role: "user" | "assistant"; text: string; source?: "ai" | "rules" }

const STARTERS = ["محتاج كام عامل وسواق في الزحمة؟", "امتى أزحم وقت عندي؟ وبكرة متوقع كام طلب؟", "أعمل عرض على إيه؟", "إزاي أقلل التأخير؟"];

/** Chat with the shop's operations assistant. Answers come from this shop's own numbers. */
export function AssistantChat({ aiEnabled }: { aiEnabled: boolean }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  function ask(q: string) {
    const question = q.trim();
    if (!question || pending) return;
    setError(null);
    const history = turns;
    setTurns([...history, { role: "user", text: question }]);
    setText("");
    start(async () => {
      const r = await askOpsAssistantAction(question, history);
      if (r.answer) setTurns((t) => [...t, { role: "assistant", text: r.answer!, source: r.source }]);
      else setError(r.error ?? "حصلت مشكلة.");
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex max-h-[28rem] min-h-40 flex-col gap-2 overflow-y-auto rounded-control bg-canvas p-3" aria-live="polite">
        {turns.length === 0 ? (
          <p className="text-sm text-ink-muted">اسألني أي حاجة عن شغل محلك: الزحمة، العمالة، المنتجات، العروض، التأخير. بجاوب من أرقام محلك انت بس.</p>
        ) : null}
        {turns.map((t, i) => (
          <div key={i} className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${t.role === "user" ? "self-start bg-navy-900 text-white" : "self-end border border-line bg-surface"}`}>
            {t.text}
            {t.role === "assistant" && <p className="mt-2 text-[11px] text-ink-muted">{t.source === "ai" ? "تحليل بمساعدة نموذج لغوي" : "تحليل مدمج من بيانات محلك"}</p>}
          </div>
        ))}
        {pending ? <div className="self-end rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink-muted">بفكر...</div> : null}
        <div ref={endRef} />
      </div>
      {turns.length === 0 ? (
        <div className="flex flex-wrap gap-2">
          {STARTERS.map((s) => (
            <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm hover:border-accent">{s}</button>
          ))}
        </div>
      ) : null}
      <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="اكتب سؤالك..." aria-label="سؤالك للمساعد" className="min-w-0 flex-1 rounded-control border border-line bg-surface px-3 py-2.5 text-sm" />
        <button type="submit" disabled={pending || !text.trim()} className="inline-flex items-center gap-1.5 rounded-control bg-accent px-4 font-bold text-navy-950 disabled:opacity-50">
          <Icon name="send" className="size-4" flip /> اسأل
        </button>
      </form>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <p className="text-xs text-ink-muted">{aiEnabled ? "المساعد بيستخدم ذكاء اصطناعي، وبيعتمد على أرقام محلك. راجع أي قرار مهم قبل ما تنفذه." : "المساعد شغال بالتحليل المدمج في روكت."}</p>
    </div>
  );
}
