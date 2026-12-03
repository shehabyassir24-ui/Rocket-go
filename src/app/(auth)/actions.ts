"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { safeNext } from "@/lib/safe-next";
import { getClientIp } from "@/lib/client-ip";
import { normalizeEmail } from "@/lib/auth/email";
import { normalizeEgyptPhone } from "@/lib/auth/phone";
import { db } from "@/lib/db";
import { checkPasswordStrength, type PasswordProblem } from "@/lib/auth/password";
import { authenticate, completePhoneVerification, registerAccount, resendSignupCode } from "@/server/auth/auth-service";
import {
  clearPendingPhone,
  createSession,
  destroyCurrentSession,
  getPendingSignup,
  setPendingSignup,
} from "@/server/auth/session";

export interface FormState {
  error?: string;
  message?: string;
  fieldErrors?: Partial<Record<string, string>>;
}

const RATE_LIMITED = "محاولات كثيرة. انتظر قليلاً ثم حاول مرة أخرى.";

const passwordMessages: Record<PasswordProblem, string> = {
  TOO_SHORT: "كلمة المرور يجب ألا تقل عن 8 أحرف.",
  TOO_LONG: "كلمة المرور طويلة جداً.",
  ALL_DIGITS: "كلمة المرور لا يجب أن تكون أرقاماً فقط.",
  COMMON: "كلمة المرور شائعة وسهلة التخمين.",
  SAME_AS_PHONE: "كلمة المرور لا يجب أن تكون رقم الهاتف.",
  NEEDS_MIX: "كلمة المرور يجب أن تجمع حروفاً مع أرقام أو رموز.",
};

function homeFor(role: string): string {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "MERCHANT":
      return "/merchant";
    case "DRIVER":
      return "/driver";
    case "CUSTOMER":
      return "/account";
    default:
      return "/account";
  }
}

// ───────────── Register ─────────────

const registerSchema = z.object({
  name: z.string().trim().min(2, "اكتب اسمك (حرفان على الأقل).").max(80, "الاسم طويل جداً."),
  phone: z.string().max(30),
  password: z.string().max(200),
  role: z.enum(["CUSTOMER", "MERCHANT"], { message: "اختر نوع الحساب." }),
  consent: z.literal("on", { message: "يجب الموافقة على سياسة الخصوصية للمتابعة." }),
});

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { fieldErrors };
  }

  const phone = normalizeEgyptPhone(parsed.data.phone);
  if (!phone) return { fieldErrors: { phone: "اكتب رقم موبايل مصري صحيح (مثال: 01012345678)." } };

  const problem = checkPasswordStrength(parsed.data.password, phone);
  if (problem) return { fieldErrors: { password: passwordMessages[problem] } };

  const result = await registerAccount(
    { name: parsed.data.name, phone, password: parsed.data.password, role: parsed.data.role },
    await getClientIp(),
  );
  if (!result.ok) return { error: result.error === "RATE_LIMITED" ? RATE_LIMITED : "تعذر إرسال رمز التحقق. حاول لاحقاً." };

  await setPendingSignup(phone, result.nonce);
  redirect("/verify");
}

// ───────────── Verify phone ─────────────

export async function verifyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const pending = await getPendingSignup();
  if (!pending) redirect("/register");

  const code = String(formData.get("code") ?? "").trim();
  if (!/^\d{6}$/.test(code)) return { fieldErrors: { code: "اكتب الرمز المكوّن من 6 أرقام." } };

  const ip = await getClientIp();
  const result = await completePhoneVerification(pending.phone, code, pending.nonce, ip);
  if (!result.ok) {
    if (result.error === "RATE_LIMITED") return { error: RATE_LIMITED };
    if (result.error === "SUSPENDED") return { error: "هذا الحساب موقوف. تواصل مع الدعم." };
    return { error: "الرمز غير صحيح أو انتهت صلاحيته." };
  }

  await clearPendingPhone();
  await createSession(result.user, ip);
  redirect(homeFor(result.user.role));
}

export async function resendCodeAction(_prev: FormState, _formData: FormData): Promise<FormState> {
  const pending = await getPendingSignup();
  if (!pending) redirect("/register");
  const result = await resendSignupCode(pending.phone, pending.nonce, await getClientIp());
  if (!result.ok && result.reason === "RATE_LIMITED") return { error: RATE_LIMITED };
  // Same neutral message even when the cooldown suppressed sending.
  return { message: "إذا كان الرقم صحيحاً سيصلك رمز جديد خلال لحظات." };
}

// ───────────── Login / logout ─────────────

const loginSchema = z.object({
  // The form sends "identifier" (an email or a phone, depending on the chosen tab); "phone" is still accepted.
  identifier: z.string().max(254).optional(),
  phone: z.string().max(30).optional(),
  password: z.string().min(1, "اكتب كلمة المرور.").max(200),
  totp: z.string().max(20).optional(), // authenticator code, or a recovery code (XXXXX-XXXXX)
  next: z.string().max(300).optional(),
});

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  const raw = (parsed.success ? (parsed.data.identifier ?? parsed.data.phone ?? "") : "").trim();
  if (!parsed.success || !raw) return { error: "اكتب الإيميل أو رقم الموبايل وكلمة المرور." };

  const ip = await getClientIp();
  const invalid: FormState = { error: "بيانات الدخول أو كلمة المرور غير صحيحة." };
  let phone: string | null;
  if (raw.includes("@")) {
    // Email sign-in resolves to the account's phone, then follows the exact same checks (rate limits, lockout, password).
    // An unknown email still runs the full check on a number no account can have, so it answers in the same time.
    const email = normalizeEmail(raw);
    const owner = email ? await db.user.findUnique({ where: { email }, select: { phone: true } }) : null;
    phone = owner?.phone ?? "+200000000000";
  } else {
    phone = normalizeEgyptPhone(raw);
  }
  if (!phone) return invalid;

  const result = await authenticate({ phone, password: parsed.data.password, totp: parsed.data.totp || undefined }, ip);
  if (!result.ok) {
    switch (result.error) {
      case "RATE_LIMITED":
        return { error: RATE_LIMITED };
      case "SUSPENDED":
        return { error: "هذا الحساب موقوف. تواصل مع الدعم." };
      case "NEEDS_VERIFICATION":
        await setPendingSignup(phone, result.nonce);
        redirect("/verify");
      default:
        return invalid;
    }
  }

  await createSession(result.user, ip);
  redirect(safeNext(parsed.data.next) ?? homeFor(result.user.role));
}

export async function logoutAction(): Promise<void> {
  await destroyCurrentSession();
  redirect("/login");
}
