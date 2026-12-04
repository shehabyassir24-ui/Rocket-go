"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/states";
import type { FormState } from "@/lib/form-state";
import { SUGGESTION_STATUS_LABELS, SUGGESTION_STATUSES, type SuggestionStatusCode } from "@/lib/suggestions";
import { handleSuggestionAction } from "./actions";

const idle: FormState = {};

export function AdminSuggestionForm({ id, status, reply, isPublic }: { id: string; status: SuggestionStatusCode; reply: string; isPublic: boolean }) {
  const [state, action, pending] = useActionState(handleSuggestionAction, idle);
  return (
    <form action={action} className="flex flex-col gap-2 rounded-control border border-line bg-canvas/60 p-3">
      <input type="hidden" name="suggestionId" value={id} />
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold">
          الحالة
          <select name="status" defaultValue={status} className="h-10 rounded-control border border-line bg-surface px-2 text-sm">
            {SUGGESTION_STATUSES.map((s) => <option key={s} value={s}>{SUGGESTION_STATUS_LABELS[s]}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="isPublic" defaultChecked={isPublic} className="size-4" />
          يظهر في «الأكثر طلباً» والناس تقدر تأيده
        </label>
      </div>
      <textarea name="reply" defaultValue={reply} maxLength={1000} rows={2} placeholder="رد لصاحب الاقتراح (بيوصله إشعار). لازم لو هترفض." className="w-full rounded-control border border-line bg-surface p-2 text-sm" />
      {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
      {state.message ? <Notice tone="success">{state.message}</Notice> : null}
      <Button type="submit" size="sm" loading={pending} className="w-fit">حفظ والرد</Button>
    </form>
  );
}
