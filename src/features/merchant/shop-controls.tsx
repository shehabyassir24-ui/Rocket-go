"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import type { FormState } from "@/lib/form-state";
import { prepTimeAction, shopPauseAction } from "@/app/merchant/actions";

const idle: FormState = {};

function until(iso: string): string {
  const d = new Date(iso);
  if (d.getUTCFullYear() >= 2100) return "لحد ما تفتح تاني";
  return `لحد ${new Intl.DateTimeFormat("ar-EG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Cairo" }).format(d)}`;
}

/** Open/busy switch and usual preparation time, at the top of the shop's dashboard. */
export function ShopControls({ pausedUntil, prepMinutes }: { pausedUntil: string | null; prepMinutes: number | null }) {
  const [state, prepAction, pending] = useActionState(prepTimeAction, idle);
  const paused = pausedUntil !== null;
  return (
    <section aria-label="استقبال الطلبات" className={cn("flex flex-col gap-4 rounded-card border p-4 shadow-card", paused ? "border-warning/50 bg-warning-soft" : "border-line bg-surface")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className={cn("relative flex size-3")}>
            {!paused ? <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" /> : null}
            <span className={cn("relative inline-flex size-3 rounded-full", paused ? "bg-warning" : "bg-success")} />
          </span>
          <div>
            <h2 className="text-lg font-bold">{paused ? "مش بتستقبل طلبات دلوقتي" : "بتستقبل طلبات"}</h2>
            <p className="text-sm text-ink-muted">{paused ? `الطلبات الجديدة متوقفة ${until(pausedUntil!)}. الطلبات اللي اتطلبت قبل كده شغالة عادي.` : "العملاء يقدروا يطلبوا منك دلوقتي (في مواعيد العمل)."}</p>
          </div>
        </div>
        {paused ? (
          <form action={shopPauseAction}>
            <input type="hidden" name="pause" value="resume" />
            <Button type="submit">افتح استقبال الطلبات</Button>
          </form>
        ) : null}
      </div>
      {!paused ? (
        <form action={shopPauseAction} className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">عندك ضغط؟ وقّف الطلبات:</span>
          {[
            ["30", "نص ساعة"],
            ["60", "ساعة"],
            ["120", "ساعتين"],
            ["reopen", "لحد ما أفتح"],
          ].map(([value, label]) => (
            <button key={value} type="submit" name="pause" value={value} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-semibold hover:border-warning hover:bg-warning-soft">
              {label}
            </button>
          ))}
        </form>
      ) : null}
      <form action={prepAction} className="flex flex-wrap items-end gap-2 border-t border-line/70 pt-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          <span className="flex items-center gap-1.5"><Icon name="clock" className="size-4" /> وقت التجهيز المعتاد (بالدقايق)</span>
          <input name="prepMinutes" type="number" inputMode="numeric" min={1} max={240} defaultValue={prepMinutes ?? ""} placeholder="مثلاً 20" className="w-32 rounded-control border border-line bg-surface px-3 py-2" />
        </label>
        <Button type="submit" size="sm" variant="outline" loading={pending}>حفظ</Button>
        <span className="text-xs text-ink-muted">بيظهر للعملاء في صفحة المحل.</span>
        {state.error ? <p role="alert" className="w-full text-sm text-danger-ink">{state.error}</p> : null}
        {state.message ? <p className="w-full text-sm text-success-ink">{state.message}</p> : null}
      </form>
    </section>
  );
}
