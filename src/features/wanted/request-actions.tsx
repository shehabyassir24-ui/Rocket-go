"use client";

import { preparePhoto } from "@/lib/uploads/prepare-photo";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Notice } from "@/components/ui/states";
import type { FormState } from "@/lib/form-state";
import { acceptOfferAction, closeWantedAction, reopenWantedAction, type AcceptState } from "./actions";

const idle: AcceptState = {};
const select = "h-11 w-full rounded-control border border-line bg-surface px-3 text-base";

/** Choose an offer: pick the delivery address, confirm, and go pay the new order like any other. */
export function AcceptOffer({ offerId, version, totalLabel, addresses }: { offerId: string; version: string; totalLabel: string; addresses: { id: string; label: string | null; line: string }[] }) {
  const [state, action, pending] = useActionState(acceptOfferAction, idle);
  const [open, setOpen] = useState(false);

  if (addresses.length === 0) {
    return <a href="/account/addresses" className="text-sm font-bold text-accent-deep underline">ضيف عنوان الأول علشان تختار العرض</a>;
  }
  if (!open) return <Button onClick={() => setOpen(true)} className="w-full"><Icon name="check" className="size-4" /> اختار العرض ده</Button>;
  return (
    <form action={action} className="flex flex-col gap-2 rounded-control bg-canvas p-3">
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="offerId" value={offerId} />
      <label className="flex flex-col gap-1 text-sm font-semibold">
        وصّلهولي على
        <select name="addressId" defaultValue={addresses[0]!.id} className={select}>
          {addresses.map((a) => <option key={a.id} value={a.id}>{a.label || a.line}</option>)}
        </select>
      </label>
      {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
      <div className="flex gap-2">
        <Button type="submit" loading={pending} className="flex-1">أكّد بـ{totalLabel}</Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>رجوع</Button>
      </div>
      <p className="text-xs text-ink-muted">هيتعمل طلب عادي، تدفعه بنفس الطريقة، والمحل يأكد إن القطعة جاهزة.</p>
    </form>
  );
}

function SimpleAction({ action, requestId, label, variant, confirm: ask }: { action: (s: FormState, f: FormData) => Promise<FormState>; requestId: string; label: string; variant: "outline" | "primary" | "ghost"; confirm?: string }) {
  const [state, run, pending] = useActionState(action, {} as FormState);
  return (
    <form action={run} onSubmit={(e) => { if (ask && !window.confirm(ask)) e.preventDefault(); }} className="flex flex-col gap-1">
      <input type="hidden" name="requestId" value={requestId} />
      <Button type="submit" variant={variant} loading={pending} size="sm">{label}</Button>
      {state.error ? <p className="text-xs text-danger-ink">{state.error}</p> : null}
      {state.message ? <p className="text-xs text-success-ink">{state.message}</p> : null}
    </form>
  );
}

export function CloseRequest({ requestId, direct }: { requestId: string; direct?: boolean }) {
  return <SimpleAction action={closeWantedAction} requestId={requestId} label={direct ? "اقفل الطلب" : "لقيتها خلاص، اقفل الطلب"} variant="ghost" confirm={direct ? "متأكد؟ المحادثة هتبقى للقراءة بس وأي عرض هيتلغي." : "متأكد؟ الطلب هيتشال من قائمة المطلوب والعروض هتتلغي."} />;
}

export function ReopenRequest({ requestId, label = "رجّعه لقائمة المطلوب" }: { requestId: string; label?: string }) {
  return <SimpleAction action={reopenWantedAction} requestId={requestId} label={label} variant="primary" />;
}

/** Retry the photo from the request page (if the first upload failed, or to add one later). */
export function AddPhoto({ requestId, has }: { requestId: string; has: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-accent-deep">
      <Icon name="image" className="size-4" /> {busy ? "بيترفع..." : has ? "غيّر الصورة" : "ضيف صورة"}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        disabled={busy}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          e.target.value = "";
          setBusy(true); setMsg(null);
          try {
            const body = new FormData();
            body.set("file", await preparePhoto(f, "scan"));
            const res = await fetch(`/api/v1/wanted/${requestId}/image`, { method: "POST", body });
            if (!res.ok) throw new Error(res.status === 415 ? "الملف مش صورة صالحة." : res.status === 413 ? "حجم الصورة أكبر من الحد المسموح." : "معرفناش نرفع الصورة. جرّب تاني.");
            router.refresh();
          } catch (error) { setMsg(error instanceof Error ? error.message : "تعذر رفع الصورة."); }
          finally { setBusy(false); }
        }}
      />
      {msg ? <span role="alert" className="text-xs text-danger-ink">{msg}</span> : null}
    </label>
  );
}
