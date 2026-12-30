"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/states";
import { Select } from "@/components/ui/select";
import type { FormState } from "@/lib/form-state";
import { formatEgp } from "@/lib/money";
import { LocationPicker } from "@/features/shared/location-picker";
import { addAddressAction, updateAddressLocationAction } from "./actions";

export interface ZoneOption {
  id: string;
  name: string;
  feeCents: number;
}

const idle: FormState = {};

export function AddressForm({ zones }: { zones: ZoneOption[] }) {
  const [state, action, pending] = useActionState(addAddressAction, idle);
  if (zones.length === 0) return <Notice tone="warning">لا توجد مناطق توصيل متاحة حالياً. لا يمكن إضافة عنوان قبل أن تفعّل الإدارة منطقة.</Notice>;
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">إضافة عنوان</h2>
      <form action={action} className="flex flex-col gap-3">
        <Field label="اسم العنوان (اختياري)" name="label" maxLength={40} placeholder="البيت، العمل..." />
        <Field label="العنوان بالتفصيل" name="line" required minLength={5} maxLength={200} error={state.fieldErrors?.line} placeholder="الشارع، رقم العمارة، الدور، الشقة" />
        <Field label="علامة مميزة جنبك (اختياري)" name="landmark" maxLength={100} placeholder="جنب صيدلية...، قدام جامع..." />
        <Field label="تعليمات للسائق (اختياري)" name="notes" maxLength={200} placeholder="اتصل قبل ما توصل، الجرس بايظ، سيبه مع البواب..." />
        <Select label="المنطقة" name="zoneId" required defaultValue={zones[0]?.id}>
          {zones.map((z) => <option key={z.id} value={z.id}>{z.name} — رسوم التوصيل {formatEgp(z.feeCents)}</option>)}
        </Select>
        <LocationPicker />
        {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
        {state.message ? <Notice tone="success">{state.message}</Notice> : null}
        <Button type="submit" loading={pending} className="w-fit">حفظ العنوان</Button>
      </form>
    </Card>
  );
}

export function AddressLocationForm({ id, lat, lng }: { id: string; lat: number | null; lng: number | null }) {
  const [state, action, pending] = useActionState(updateAddressLocationAction, idle);
  return <details className="mt-2"><summary className="cursor-pointer text-sm font-semibold text-accent-deep">تعديل موقع التسليم</summary>
    <form action={action} className="mt-2 space-y-3">
      <input type="hidden" name="addressId" value={id} />
      <LocationPicker key={`${lat},${lng}`} initialLat={lat == null ? "" : String(lat)} initialLng={lng == null ? "" : String(lng)} />
      {state.error && <Notice tone="danger">{state.error}</Notice>}
      {state.message && <Notice tone="success">{state.message}</Notice>}
      <Button type="submit" loading={pending}>حفظ الموقع</Button>
    </form>
  </details>;
}
