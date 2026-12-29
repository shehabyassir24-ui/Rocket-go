"use client";

import { useActionState, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { createDirectAction } from "@/features/wanted/actions";
import { DESCRIPTION_MAX, TITLE_MIN } from "@/lib/wanted/rules";

export function OrderInWords({ shopId, shopName, signedIn, open }: { shopId: string; shopName: string; signedIn: boolean; open: boolean }) {
  const [body, setBody] = useState("");
  const requestKey = useRef("");
  const [state, submit, pending] = useActionState(createDirectAction, {});
  const button = "flex min-h-12 scroll-mb-24 items-center justify-center gap-2 rounded-control bg-accent px-4 py-3 font-bold text-navy-950 disabled:opacity-50";
  return (
    <section id="words" className="flex scroll-mt-28 flex-col gap-3 rounded-card border border-line bg-surface p-5 shadow-card">
      <h2 className="flex items-center gap-2 text-lg font-bold"><Icon name="messageCircle" className="size-5 text-accent-deep" />اطلب بكلماتك</h2>
      <p className="text-sm leading-6 text-ink-muted">طلبك هيوصل لـ{shopName} بس. اتفق على التفاصيل هنا، وراجع السعر والتوصيل قبل ما تأكّد.</p>
      {!open ? <p className="text-sm font-bold">المحل مش بيستقبل طلبات دلوقتي.</p> : !signedIn ? (
        <Link className={button} href={`/login?next=${encodeURIComponent("/shops/" + shopId + "#words")}`}>سجّل دخولك وابدأ الطلب</Link>
      ) : (
        <form className="flex flex-col gap-3" action={(data) => {
          requestKey.current ||= crypto.randomUUID();
          data.set("key", requestKey.current);
          submit(data);
        }}>
          <input type="hidden" name="shopId" value={shopId} />
          <textarea name="body" aria-label="تفاصيل طلبك" required minLength={TITLE_MIN} maxLength={DESCRIPTION_MAX} rows={4} readOnly={pending}
            value={body} onChange={(e) => { setBody(e.target.value); requestKey.current = ""; }}
            placeholder="اكتب الأصناف والكميات ومنطقة التوصيل من غير رقم تليفون…"
            className="scroll-mb-44 rounded-control border border-line bg-canvas p-3 text-base leading-6 focus:border-accent" />
          {state.error ? <p role="alert" className="text-sm text-danger-ink">{state.error}</p> : null}
          <button className={button} type="submit" disabled={pending || body.trim().length < TITLE_MIN}>
            <Icon name="send" className="size-5" flip />{pending ? "جاري الإرسال…" : "ابعت الطلب وافتح الشات"}
          </button>
        </form>
      )}
    </section>
  );
}
