"use client";

import { useActionState } from "react";
import { prepTimeAction } from "@/app/merchant/actions";
import type { FormState } from "@/lib/form-state";

/** One tap to set the prep time the analysis suggests. */
export function ApplyPrep({ minutes }: { minutes: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(prepTimeAction, {});
  if (state.message) return <span className="text-sm font-semibold text-success">{state.message}</span>;
  return (
    <form action={action}>
      <input type="hidden" name="prepMinutes" value={minutes} />
      <button type="submit" disabled={pending} className="rounded-full bg-navy-900 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60">طبّق {minutes} دقيقة</button>
      {state.error ? <span className="ms-2 text-xs text-danger">{state.error}</span> : null}
    </form>
  );
}
