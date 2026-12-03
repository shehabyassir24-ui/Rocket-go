"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/states";
import { setupAdminAction, type SetupState } from "./actions";

const initial: SetupState = {};

export function SetupForm() {
  const [state, action, pending] = useActionState(setupAdminAction, initial);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  if (state.done) {
    const { created, key, uri } = state.done;
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="success">{created ? "تم إنشاء حساب المدير." : "تم إصدار مفتاح المصادقة لحسابك."}</Notice>
        <div className="flex flex-col gap-3 rounded-control border border-warning/40 bg-warning-soft p-4">
          <p className="text-sm font-bold text-warning-ink">الخطوة دي مرة واحدة بس: المفتاح مش هيظهر تاني.</p>
          <ol className="flex list-decimal flex-col gap-1.5 ps-5 text-sm text-ink">
            <li>نزّل تطبيق <strong>Google Authenticator</strong> على موبايلك.</li>
            <li>من الموبايل اضغط الزرار ده، أو في التطبيق اختار «إدخال مفتاح» واكتب المفتاح:</li>
          </ol>
          <a href={uri} className="w-fit rounded-full bg-navy-900 px-4 py-2 text-sm font-bold text-white">إضافة لتطبيق المصادقة</a>
          <p dir="ltr" className="select-all rounded bg-surface p-3 text-center font-mono text-lg tracking-widest text-ink">{key.replace(/(.{4})/g, "$1 ").trim()}</p>
          <ol start={3} className="flex list-decimal flex-col gap-1.5 ps-5 text-sm text-ink">
            <li>ادخل من صفحة الدخول بإيميلك وكلمة المرور، واضغط «حساب إدارة؟ أضف رمز المصادقة» واكتب الـ6 أرقام اللي في التطبيق.</li>
            <li>من «أمان حسابي» في لوحة الإدارة اعمل رموز استرداد واحفظها.</li>
            <li>امسح SETUP_TOKEN من إعدادات Vercel واعمل Redeploy.</li>
          </ol>
        </div>
        <a href="/login" className="w-fit text-sm font-bold text-accent-deep underline">صفحة الدخول</a>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="الكود السري للإعداد (SETUP_TOKEN)" name="token" type="password" autoComplete="off" dir="ltr" required error={state.fieldErrors?.token} />
      <p className="text-xs text-ink-muted">لو عندك حساب مدير قديم مش بيعرف يدخل، اكتب إيميله وكلمة المرور بتاعته وهيطلعلك مفتاح المصادقة (الاسم والموبايل مش مهمين في الحالة دي).</p>
      <Field label="الاسم" name="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" error={state.fieldErrors?.name} />
      <Field label="الإيميل (للدخول)" name="email" type="email" inputMode="email" dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required error={state.fieldErrors?.email} />
      <Field label="رقم الموبايل" name="phone" type="tel" inputMode="tel" dir="ltr" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={state.fieldErrors?.phone} />
      <Field label="كلمة المرور (12 حرفاً على الأقل)" name="password" type="password" autoComplete="new-password" required error={state.fieldErrors?.password} />
      {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
      <Button type="submit" loading={pending}>متابعة</Button>
    </form>
  );
}
