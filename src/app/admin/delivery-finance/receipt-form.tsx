"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/states";
import { recordReceiptAction } from "./actions";

export function ReceiptForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(recordReceiptAction, {});
  return <form action={action} className="grid gap-2 border-t border-line pt-3">
    <input type="hidden" name="id" value={id} />
    <label className="grid gap-1 text-sm font-semibold">مرجع التحصيل أو رقم الإيصال
      <input className="rounded-control border border-line bg-surface px-3 py-2" name="reference" required minLength={3} maxLength={100} />
    </label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="received" value="yes" required /> أؤكد استلام حصة روكيت بالكامل</label>
    <Button type="submit" loading={pending}>تسجيل الاستلام</Button>
    {state.error && <Notice tone="danger">{state.error}</Notice>}
    {state.message && <Notice tone="success">{state.message}</Notice>}
  </form>;
}
