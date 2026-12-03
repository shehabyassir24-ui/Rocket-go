import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/states";
import { safeNext } from "@/lib/safe-next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "تسجيل الدخول" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string; next?: string }> }) {
  const { reset, next } = await searchParams;
  return (
    <Card className="flex flex-col gap-5">
      <h1 className="text-xl font-bold">تسجيل الدخول</h1>
      {reset === "1" ? <Notice tone="success">تم تغيير كلمة المرور. سجّل الدخول بالجديدة.</Notice> : null}
      <LoginForm next={safeNext(next) ?? undefined} />
      {next && safeNext(next) ? <p className="-mt-2 text-center text-xs text-ink-muted">سجّل دخولك وهنرجّعك للصفحة اللي كنت فيها.</p> : null}
      <p className="text-center text-sm text-ink-muted">
        ليس لديك حساب؟ <Link href="/register" className="font-semibold text-brand underline">إنشاء حساب</Link>
      </p>
    </Card>
  );
}
