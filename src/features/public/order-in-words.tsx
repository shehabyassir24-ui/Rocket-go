"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";

const MAX = 600;

/**
 * "اطلب بكلماتك": for things that are not on the menu, or for people who prefer to just write their list. The text goes
 * to the shop's own WhatsApp (pre-filled message, the customer presses send there). Nothing is stored by Rocket and no
 * order is created; the page says so. Without a WhatsApp number it offers the shop's phone instead.
 */
export function OrderInWords({ shopName, whatsapp, phone }: { shopName: string; whatsapp?: string; phone?: string }) {
  const [text, setText] = useState("");
  if (!whatsapp && !phone) return null;
  const message = `السلام عليكم، أنا جاي من Rocket وعايز أطلب من ${shopName}:\n${text.trim()}`;
  const waHref = whatsapp ? `https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(message)}` : null;

  return (
    <section aria-labelledby="words-title" className="flex flex-col gap-3 rounded-card border border-line bg-surface p-5 shadow-card">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-2xl bg-brand-soft text-accent-deep"><Icon name="edit" className="size-5" /></span>
        <div>
          <h2 id="words-title" className="font-bold">اطلب بكلماتك</h2>
          <p className="text-xs text-ink-muted">مش لاقي اللي عايزه في القائمة؟ اكتب طلبك وابعته للنشاط مباشرة.</p>
        </div>
      </div>
      {waHref ? (
        <>
          <label htmlFor="words" className="sr-only">طلبك</label>
          <textarea
            id="words"
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MAX))}
            rows={3}
            placeholder="مثال: ٢ كيلو طماطم، علبة جبنة، وعيش بلدي"
            className="w-full resize-none rounded-control border border-line bg-surface-muted p-3 text-sm placeholder:text-ink-faint focus:border-accent focus:bg-surface"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="num text-xs text-ink-faint">{text.length}/{MAX}</span>
            <a
              href={text.trim() ? waHref : undefined}
              aria-disabled={!text.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-success px-5 py-2.5 text-sm font-bold text-white hover:bg-success-ink aria-disabled:pointer-events-none aria-disabled:opacity-50"
            >
              <Icon name="send" className="size-4" />
              ابعت على واتساب
            </a>
          </div>
          <p className="text-xs text-ink-faint">الرسالة تتفتح في واتساب وإنت اللي بتضغط إرسال. الطلبات المكتوبة يتفق عليها النشاط معاك مباشرة ولا تظهر في «طلباتي».</p>
        </>
      ) : (
        <a href={`tel:${phone}`} className="inline-flex w-fit items-center gap-2 rounded-full bg-navy-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-navy-800">
          <Icon name="phone" className="size-4" />
          <span>اتصل بالنشاط</span>
          <span dir="ltr" className="num">{phone}</span>
        </a>
      )}
    </section>
  );
}
