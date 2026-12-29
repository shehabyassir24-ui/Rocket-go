"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

interface Message {
  id: string;
  body: string;
  mine: boolean;
  createdAt: string;
  read: boolean;
}
interface Thread {
  messages: Message[];
  canSend: boolean;
  otherName: string;
  version?: string;
}

const POLL_MS = 5000;
const ERRORS: Record<string, string> = {
  CLOSED: "المحادثة اتقفلت لأن الطلب خلص من أكتر من 3 أيام.",
  RATE_LIMITED: "استنى شوية قبل ما تبعت رسايل تانية.",
};

function time(iso: string) {
  return new Intl.DateTimeFormat("ar-EG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Cairo" }).format(new Date(iso));
}

/**
 * Chat between the customer and the shop about one sub-order. New messages arrive by polling every 5 seconds while
 * the page is visible (no live socket on this hosting). `title` overrides the header.
 */
export function OrderChat({ orderId, title, className, version }: { orderId: string; version?: string; title?: string; className?: string }) {
  const router = useRouter();
  const kind = version === undefined ? "orders" : "wanted";
  const [thread, setThread] = useState<Thread | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/${kind}/${encodeURIComponent(orderId)}/messages`, { cache: "no-store" });
      if (!res.ok) return;
      const next = (await res.json()) as Thread;
      setThread(next);
      if (next.version && next.version !== version) router.refresh();
    } catch {
      /* offline: try again on the next tick */
    }
  }, [orderId, kind, version, router]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  // Keep the newest message in view when one arrives.
  useEffect(() => {
    const count = thread?.messages.length ?? 0;
    if (count !== lastCount.current && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
    lastCount.current = count;
  }, [thread]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/${kind}/${encodeURIComponent(orderId)}/messages`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body }) });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: { code?: string } };
        const code = data.error?.code ?? "";
        if (kind === "wanted" && code === "INVALID_REQUEST") setError("اكتب رسالتك من غير لينكات أو أرقام تليفون.");
        else if (kind === "wanted" && code === "CLOSED") setError("الطلب اتقفل. تابع من صفحة الطلب.");
        else setError(ERRORS[code] ?? "الرسالة متبعتتش. جرّب تاني.");
        return;
      }
      setText("");
      await load();
    } catch {
      setError("تعذّر الاتصال. راجع المحادثة قبل ما تبعت تاني.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section aria-label="المحادثة" className={cn("flex flex-col overflow-hidden rounded-card border border-line bg-surface shadow-card", className)}>
      <header className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Icon name="messageCircle" className="size-5 text-accent-deep" />
        <h2 className="font-bold">{title ?? (thread ? `المحادثة مع ${thread.otherName}` : "المحادثة")}</h2>
      </header>
      <div ref={listRef} aria-live="polite" className="flex max-h-96 min-h-48 flex-col gap-2 overflow-y-auto bg-canvas px-3 py-4">
        {thread === null ? (
          <p className="m-auto text-sm text-ink-muted">جاري التحميل…</p>
        ) : thread.messages.length === 0 ? (
          <p className="m-auto max-w-64 text-center text-sm text-ink-muted">مفيش رسايل لسه. اكتب هنا لو عندك سؤال أو طلب خاص بالأوردر ده.</p>
        ) : (
          thread.messages.map((m) => (
            <div key={m.id} className={cn("flex max-w-[80%] flex-col gap-0.5 rounded-2xl px-3 py-2 text-sm shadow-sm", m.mine ? "self-start rounded-ss-sm bg-accent text-navy-950" : "self-end rounded-se-sm bg-surface text-ink")}>
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <span className={cn("flex items-center gap-1 text-[11px]", m.mine ? "text-navy-950/70" : "text-ink-muted")}>
                <span className="num">{time(m.createdAt)}</span>
                {m.mine ? <Icon name="check" className={cn("size-3", m.read && "text-navy-950")} label={m.read ? "اتقرت" : "اتبعتت"} /> : null}
              </span>
            </div>
          ))
        )}
      </div>
      {thread?.canSend === false ? (
        <p className="border-t border-line px-4 py-3 text-center text-sm text-ink-muted">المحادثة للقراءة بس.</p>
      ) : (
        <form onSubmit={send} className="flex items-end gap-2 border-t border-line p-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) void send(e);
            }}
            rows={1}
            maxLength={1000}
            placeholder="اكتب رسالتك…"
            aria-label="رسالتك"
            className="max-h-32 min-h-11 flex-1 resize-none rounded-control border border-line bg-canvas px-3 py-2.5 text-sm focus:border-accent focus:outline-none"
          />
          <button type="submit" disabled={sending || !text.trim()} aria-label="إرسال" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-navy-950 transition active:scale-95 disabled:opacity-40">
            <Icon name="send" flip className="size-5" />
          </button>
        </form>
      )}
      {error ? <p role="alert" className="px-4 pb-3 text-sm text-danger-ink">{error}</p> : null}
    </section>
  );
}
