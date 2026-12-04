"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DAY_LABELS_AR, DISPLAY_ORDER, type OpeningHours } from "@/lib/catalog/opening-hours";
import type { FormState } from "@/lib/form-state";
import { saveMerchantAction } from "./actions";

export interface ProfileDefaults {
  name: string;
  description: string;
  businessType: string;
  phone: string;
  address: string;
  lat: string;
  lng: string;
  hours: OpeningHours;
  phones: string;
  whatsapp: string;
  facebook: string;
  instagram: string;
  tiktok: string;
  website: string;
  payVodafoneCash: string;
  payInstapay: string;
}

const initial: FormState = {};

export function ProfileForm({ defaults, businessTypes, canEdit }: { defaults: ProfileDefaults; businessTypes: { code: string; nameAr: string }[]; canEdit: boolean }) {
  const [state, formAction, pending] = useActionState(saveMerchantAction, initial);
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <fieldset disabled={!canEdit} className="flex flex-col gap-4">
        <Field label="اسم النشاط" name="name" defaultValue={defaults.name} required error={errors.name} />
        <Select label="نوع النشاط" name="businessType" defaultValue={defaults.businessType} required error={errors.businessType}>
          <option value="" disabled>اختر</option>
          {businessTypes.map((t) => (
            <option key={t.code} value={t.code}>{t.nameAr}</option>
          ))}
        </Select>
        <Textarea
          label="وصف النشاط (اختياري)"
          name="description"
          rows={4}
          maxLength={500}
          defaultValue={defaults.description}
          hint="اكتب للعملاء بتبيع إيه، أشهر حاجة عندك، ومواعيد التوصيل. حتى 500 حرف."
          error={errors.description}
        />
        <Field label="رقم التواصل (اختياري)" name="phone" type="tel" inputMode="tel" dir="ltr" defaultValue={defaults.phone} error={errors.phone} />
        <Field label="العنوان (اختياري)" name="address" defaultValue={defaults.address} error={errors.address} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="خط العرض (اختياري)" name="lat" inputMode="decimal" dir="ltr" defaultValue={defaults.lat} error={errors.location} />
          <Field label="خط الطول (اختياري)" name="lng" inputMode="decimal" dir="ltr" defaultValue={defaults.lng} />
        </div>

        <fieldset className="flex flex-col gap-3 rounded-control border border-brand/40 bg-brand-soft/30 p-4">
          <legend className="px-1 text-sm font-semibold">أرقام استلام فلوس الطلبات</legend>
          <p className="text-xs text-ink-muted">العميل بيحوّل تمن الطلب على الأرقام دي مباشرة وبيرفع الإيصال، وانت بتأكد الاستلام. لو سبتهم فاضيين، العميل هيشوف أرقام التحويل العامة بتاعة المنصة.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="رقم فودافون كاش" name="payVodafoneCash" type="tel" inputMode="tel" dir="ltr" placeholder="01xxxxxxxxx" defaultValue={defaults.payVodafoneCash} error={errors.payVodafoneCash} />
            <Field label="انستا باي (رقم أو عنوان)" name="payInstapay" dir="ltr" placeholder="01xxxxxxxxx أو name@instapay" defaultValue={defaults.payInstapay} error={errors.payInstapay} />
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-3 rounded-control border border-line p-4">
          <legend className="px-1 text-sm font-semibold">التواصل والسوشيال (اختياري، يظهر في صفحة نشاطك)</legend>
          <Field label="رقم واتساب" name="whatsapp" type="tel" inputMode="tel" dir="ltr" defaultValue={defaults.whatsapp} hint="العملاء يقدروا يكلموك ويبعتوا طلب بكلماتهم على واتساب." error={errors.whatsapp} />
          <Textarea label="أرقام تواصل إضافية (رقم في كل سطر، حتى 5)" name="phones" dir="ltr" rows={2} defaultValue={defaults.phones} error={errors.contactPhones} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="فيسبوك (رابط)" name="facebook" dir="ltr" placeholder="https://facebook.com/..." defaultValue={defaults.facebook} error={errors.facebook} />
            <Field label="إنستجرام (رابط)" name="instagram" dir="ltr" placeholder="https://instagram.com/..." defaultValue={defaults.instagram} error={errors.instagram} />
            <Field label="تيك توك (رابط)" name="tiktok" dir="ltr" placeholder="https://tiktok.com/@..." defaultValue={defaults.tiktok} error={errors.tiktok} />
            <Field label="الموقع الإلكتروني" name="website" dir="ltr" placeholder="https://..." defaultValue={defaults.website} error={errors.website} />
          </div>
        </fieldset>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold">ساعات العمل (بتوقيت القاهرة)</p>
          {DISPLAY_ORDER.map((day) => {
            const interval = defaults.hours[day][0];
            return (
              <div key={day} className="flex flex-col gap-2 rounded-control border border-line p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">{DAY_LABELS_AR[day]}</span>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name={`h:${day}:closed`} defaultChecked={defaults.hours[day].length === 0} className="size-4" />
                    مغلق هذا اليوم
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2 [&_input]:min-w-0">
                  <Field label="من" name={`h:${day}:open`} type="time" dir="ltr" defaultValue={interval?.open ?? "09:00"} />
                  <Field label="إلى" name={`h:${day}:close`} type="time" dir="ltr" defaultValue={interval?.close === "24:00" ? "23:59" : (interval?.close ?? "22:00")} />
                </div>
              </div>
            );
          })}
          {errors.hours ? <p role="alert" className="text-sm font-medium text-danger-ink">{errors.hours}</p> : null}
        </div>
      </fieldset>

      {state.error ? <p role="alert" className="rounded-control bg-danger-soft p-3 text-sm font-medium text-danger-ink">{state.error}</p> : null}
      {state.message ? <p role="status" className="rounded-control bg-success-soft p-3 text-sm font-medium text-success-ink">{state.message}</p> : null}
      {canEdit ? <Button type="submit" loading={pending}>حفظ</Button> : null}
    </form>
  );
}
