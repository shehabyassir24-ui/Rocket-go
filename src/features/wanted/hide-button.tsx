"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/form-state";
import { hideWantedAction } from "./actions";

export function HideWanted({ requestId }: { requestId: string }) {
  const [state, action, pending] = useActionState(hideWantedAction, {} as FormState);
  return (
    <form action={action} onSubmit={(e) => { if (!window.confirm("إخفاء الطلب ده من كل القوائم؟")) e.preventDefault(); }}>
      <input type="hidden" name="requestId" value={requestId} />
      <Button type="submit" variant="danger" size="sm" loading={pending}>إخفاء</Button>
      {state.error ? <p className="text-xs text-danger-ink">{state.error}</p> : null}
    </form>
  );
}
