"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/password-field";

/**
 * Backup codes for the administrator's own sign-in: each replaces the authenticator code once, for when the phone
 * is lost. Creating a new set needs the password again and cancels the old set. The codes are shown only once.
 */
export function RecoveryCodes() {
  const [unused, setUnused] = useState<number | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void fetch("/api/v1/admin/recovery-codes").then(async (r) => (r.ok ? setUnused(((await r.json()) as { unused: number }).unused) : null)).catch(() => null);
  }, []);

  async function create(form: FormData) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/recovery-codes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: String(form.get("password") ?? "") }) });
      if (res.ok) {
        const body = (await res.json()) as { codes: string[] };
        setCodes(body.codes);
        setUnused(body.codes.length);
      } else setError(res.status === 429 ? "محاولات كثيرة. حاول بعد ساعة." : "كلمة المرور غير صحيحة.");
    } catch {
      setError("تعذر الاتصال. حاول تاني.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-muted">
        لو موبايل تطبيق المصادقة ضاع، تقدر تدخل برمز استرداد بدل الرمز المكوّن من 6 أرقام. كل رمز يشتغل مرة واحدة.
        {unused !== null ? <> متبقي معاك: <strong className="num text-ink">{unused}</strong> رمز.</> : null}
      </p>
      {codes ? (
        <div className="flex flex-col gap-3 rounded-control border border-warning/40 bg-warning-soft p-4">
          <p className="text-sm font-bold text-warning-ink">احفظ الرموز دي دلوقتي في مكان آمن خارج الموبايل. مش هتظهر تاني.</p>
          <ul className="grid grid-cols-2 gap-2 font-latin text-sm sm:grid-cols-5" dir="ltr">
            {codes.map((c) => <li key={c} className="rounded bg-surface px-2 py-1 text-center font-mono">{c}</li>)}
          </ul>
          <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => void navigator.clipboard?.writeText(codes.join("\n")).then(() => setCopied(true))}>
            {copied ? "تم النسخ" : "نسخ الرموز"}
          </Button>
        </div>
      ) : (
        <form action={(f) => void create(f)} className="flex max-w-md flex-col gap-3">
          <PasswordField label="كلمة المرور الحالية" name="password" autoComplete="current-password" required />
          {error ? <p role="alert" className="text-sm font-medium text-danger-ink">{error}</p> : null}
          <Button type="submit" loading={busy} className="w-fit">إنشاء رموز استرداد جديدة</Button>
          <p className="text-xs text-ink-faint">إنشاء رموز جديدة يلغي أي رموز قديمة لم تُستخدم.</p>
        </form>
      )}
    </div>
  );
}
