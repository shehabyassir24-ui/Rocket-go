"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/states";
import type { FormState } from "@/lib/form-state";
import { VehicleSelect } from "@/features/merchant/drivers-panel";
import { adminCreateDriverAction } from "@/app/admin/drivers/actions";

const idle: FormState = {};

export function AdminDriverForm() {
  const [state, action, pending] = useActionState(adminCreateDriverAction, idle);
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">إضافة سائق</h2>
      <p className="text-sm text-ink-muted">السائقين بيتضافوا من هنا بس. اكتب بياناته واختار نوع المركبة، وادّيله كلمة المرور يدخل بيها.</p>
      <form action={action} className="grid gap-3 sm:grid-cols-2">
        <Field label="الاسم" name="name" required minLength={2} maxLength={80} />
        <Field label="رقم الموبايل" name="phone" dir="ltr" inputMode="tel" required />
        <VehicleSelect />
        <Field label="كلمة المرور" name="password" type="password" autoComplete="new-password" required minLength={8} />
        <div className="flex flex-col gap-2 sm:col-span-2">
          {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
          {state.message ? <Notice tone="success">{state.message}</Notice> : null}
          <Button type="submit" loading={pending} className="w-fit">إنشاء حساب السائق</Button>
        </div>
      </form>
    </Card>
  );
}
