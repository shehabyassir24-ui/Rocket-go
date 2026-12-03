import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireRole } from "@/server/auth/guards";
import { RecoveryCodes } from "./recovery-codes";

export const metadata: Metadata = { title: "أمان حسابي" };

/** Any administrator, whatever their permissions: their own sign-in protection. */
export default async function AdminSecurityPage() {
  await requireRole("ADMIN");
  return (
    <>
      <PageHeader title="أمان حسابي" />
      <Card className="flex max-w-3xl flex-col gap-3">
        <h2 className="text-lg font-bold">الدخول بخطوتين</h2>
        <p className="text-sm text-ink-muted">
          دخول الإدارة بيحتاج كلمة المرور ورمز من تطبيق المصادقة (Google أو Microsoft Authenticator). لو غيّرت الموبايل أو ضاع،
          حد عنده صلاحية على السيرفر يقدر يطلعلك مفتاح جديد بالأمر <code dir="ltr" className="rounded bg-canvas px-1.5 py-0.5 text-xs">npm run admin:create -- --reset-authenticator --email ...</code>
        </p>
      </Card>
      <Card className="flex max-w-3xl flex-col gap-3">
        <h2 className="text-lg font-bold">رموز الاسترداد</h2>
        <RecoveryCodes />
      </Card>
    </>
  );
}
