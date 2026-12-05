import "server-only";
import { Prisma, type Role } from "@prisma/client";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { writeAudit } from "@/lib/audit";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getSetting } from "@/lib/settings";
import { burnPasswordCheck, hashPassword, verifyPassword } from "@/lib/auth/password";
import { decryptSecret, parseEncryptionKey } from "@/lib/auth/secret-box";
import { generateSignupNonce } from "@/lib/auth/tokens";
import { normalizeEmail } from "@/lib/auth/email";
import { consumeEmailCode, issueEmailCode } from "./email-codes";
import { verifyTotp } from "@/lib/auth/totp";
import { redeemRecoveryCode } from "./admin-recovery";
import { findReferrer } from "@/server/referrals/service";

export const CONSENT_VERSION = "2026-10-v1";

// ───────────── Registration (activated by a code sent to the email; there is no SMS) ─────────────

export interface RegisterInput {
  name: string;
  phone: string; // already normalized to E.164; a contact number, not proven by a code
  email: string;
  password: string;
  role: "CUSTOMER" | "MERCHANT" | "DRIVER";
  referralCode?: string; // optional invite code from a friend ("ادعي صاحبك"); ignored unless valid
}

export type RegisterResult = { ok: true } | { ok: false; error: "RATE_LIMITED" | "SEND_FAILED" };

const SELF_SIGNUP_ROLES: readonly Role[] = ["CUSTOMER", "MERCHANT", "DRIVER"];

/**
 * The answer is identical whether the phone or email is new, pending or already registered, so this endpoint cannot be
 * used to discover accounts. A code goes only to the address of a new account, or of a pending account that was itself
 * created by sign-up (a pending driver account made by a shop has no email and can never be taken over this way).
 */
export async function registerAccount(input: RegisterInput, ip: string): Promise<RegisterResult> {
  const perHour = await getSetting("auth.register.max_per_ip_per_hour");
  if (ip !== "unknown" && !(await consumeRateLimit(`register:ip:${ip}`, perHour, 3600))) {
    return { ok: false, error: "RATE_LIMITED" };
  }

  // Hash first so response time is the same for every branch.
  const passwordHash = await hashPassword(input.password);
  const email = normalizeEmail(input.email);
  if (!email || !SELF_SIGNUP_ROLES.includes(input.role)) return { ok: true };
  const existing = await db.user.findUnique({ where: { phone: input.phone } });
  // Only new customers can be invited. An invalid or unknown code is silently ignored (no account discovery).
  const referrer = input.role === "CUSTOMER" && input.referralCode ? await findReferrer(input.referralCode) : null;
  const referredById = referrer && referrer.id !== existing?.id ? referrer.id : null;
  const details = { name: input.name, passwordHash, role: input.role, email, consentVersion: CONSENT_VERSION, consentAcceptedAt: new Date(), referredById };
  let targetId: string | null = null;

  try {
    if (!existing) {
      targetId = (await db.user.create({ data: { phone: input.phone, status: "PENDING", ...details }, select: { id: true } })).id;
    } else if (existing.status === "PENDING" && !existing.emailVerifiedAt && existing.email && SELF_SIGNUP_ROLES.includes(existing.role)) {
      // The newest submission replaces an unactivated sign-up's details; the code goes to the new address only.
      await db.user.update({ where: { id: existing.id }, data: details });
      targetId = existing.id;
    }
  } catch (error) {
    // The email (or, in a race, the phone) already belongs to another account: answer the same and send nothing.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    targetId = null;
  }

  if (targetId) {
    const sent = await issueEmailCode(targetId, email, "VERIFY_EMAIL", ip);
    if (!sent.ok) return { ok: false, error: sent.reason };
  }
  return { ok: true };
}

// ───────────── Activation by email code ─────────────

export type VerifyResult =
  | { ok: true; user: { id: string; role: Role } }
  | { ok: false; error: "INVALID_CODE" | "RATE_LIMITED" | "SUSPENDED" };

export async function completeEmailActivation(phone: string, code: string, ip: string): Promise<VerifyResult> {
  const perPhone = await getSetting("auth.login.max_per_phone_per_10min");
  if (!(await consumeRateLimit(`verify:phone:${phone}`, perPhone, 600))) return { ok: false, error: "RATE_LIMITED" };

  const user = await db.user.findUnique({ where: { phone } });
  if (!user) return { ok: false, error: "INVALID_CODE" };
  if (user.status === "SUSPENDED") return { ok: false, error: "SUSPENDED" };
  if (user.status !== "PENDING" || !user.email) return { ok: false, error: "INVALID_CODE" };
  if (!(await consumeEmailCode(user.id, "VERIFY_EMAIL", code, user.email))) return { ok: false, error: "INVALID_CODE" };

  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { status: "ACTIVE", emailVerifiedAt: new Date(), signupNonceHash: null } });
    if (user.role === "CUSTOMER" || user.role === "MERCHANT") {
      await tx.starAccount.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id } });
    }
    await writeAudit({ actorId: user.id, action: "USER_EMAIL_VERIFIED", entityType: "User", entityId: user.id, ip }, tx);
  });
  return { ok: true, user: { id: user.id, role: user.role } };
}

export type ResendResult = { ok: true } | { ok: false; reason: "RATE_LIMITED" | "SEND_FAILED" };

/** Re-send the activation code to the account's own email. Neutral for unknown or already active numbers. */
export async function resendActivationCode(phone: string, ip: string): Promise<ResendResult> {
  const user = await db.user.findUnique({ where: { phone } });
  if (!user || user.status !== "PENDING" || !user.email || user.emailVerifiedAt) return { ok: true };
  const sent = await issueEmailCode(user.id, user.email, "VERIFY_EMAIL", ip);
  return sent.ok ? { ok: true } : { ok: false, reason: sent.reason };
}

// ───────────── Login ─────────────

export interface LoginInput {
  phone: string; // normalized
  password: string;
  totp?: string;
}

export type LoginResult =
  | { ok: true; user: { id: string; role: Role } }
  | { ok: false; error: "INVALID" | "RATE_LIMITED" | "SUSPENDED" }
  | { ok: false; error: "NEEDS_VERIFICATION"; nonce: string };

async function registerFailedLogin(userId: string, ip: string): Promise<void> {
  const [maxFailures, lockMinutes] = await Promise.all([getSetting("auth.login.max_failures"), getSetting("auth.login.lock_minutes")]);
  const updated = await db.user.update({
    where: { id: userId },
    data: { failedLoginCount: { increment: 1 } },
    select: { failedLoginCount: true },
  });
  if (updated.failedLoginCount >= maxFailures) {
    await db.user.update({
      where: { id: userId },
      data: { failedLoginCount: 0, lockedUntil: new Date(Date.now() + lockMinutes * 60_000) },
    });
    await writeAudit({ actorId: userId, action: "ACCOUNT_LOCKED", entityType: "User", entityId: userId, ip });
  }
}

/** Every failure returns the same INVALID error and costs the same time, so accounts cannot be enumerated. */
export async function authenticate(input: LoginInput, ip: string): Promise<LoginResult> {
  const [perIp, perPhone] = await Promise.all([
    getSetting("auth.login.max_per_ip_per_10min"),
    getSetting("auth.login.max_per_phone_per_10min"),
  ]);
  if (ip !== "unknown" && !(await consumeRateLimit(`login:ip:${ip}`, perIp, 600))) return { ok: false, error: "RATE_LIMITED" };
  if (!(await consumeRateLimit(`login:phone:${input.phone}`, perPhone, 600))) return { ok: false, error: "RATE_LIMITED" };

  const user = await db.user.findUnique({ where: { phone: input.phone } });
  const passwordOk = user ? await verifyPassword(input.password, user.passwordHash) : (await burnPasswordCheck(input.password), false);

  if (user?.lockedUntil && user.lockedUntil > new Date()) return { ok: false, error: "INVALID" };
  if (!user || !passwordOk) {
    if (user) await registerFailedLogin(user.id, ip);
    return { ok: false, error: "INVALID" };
  }

  if (user.status === "SUSPENDED") return { ok: false, error: "SUSPENDED" };
  if (user.status === "PENDING") {
    // The caller just proved they know this account's password: send a fresh activation code to its email.
    if (user.email && !user.emailVerifiedAt) await issueEmailCode(user.id, user.email, "VERIFY_EMAIL", ip);
    return { ok: false, error: "NEEDS_VERIFICATION", nonce: generateSignupNonce() };
  }

  // Administrators must also present a second factor: an authenticator code (replay-protected), or one of their
  // single-use recovery codes when the phone with the authenticator is lost.
  if (user.role === "ADMIN") {
    const second = (input.totp ?? "").trim();
    if (!second) return { ok: false, error: "INVALID" };
    if (/^\d{6}$/.test(second)) {
      if (!user.totpSecretEnc) return { ok: false, error: "INVALID" };
      let secret: Buffer;
      try {
        secret = decryptSecret(parseEncryptionKey(getEnv().DATA_ENCRYPTION_KEY), user.totpSecretEnc);
      } catch {
        return { ok: false, error: "INVALID" };
      }
      const step = verifyTotp(secret, second, Date.now(), user.lastTotpStep);
      if (step === null) {
        await registerFailedLogin(user.id, ip);
        return { ok: false, error: "INVALID" };
      }
      // Atomic: only one request can consume a given time step.
      const claimed = await db.user.updateMany({
        where: { id: user.id, OR: [{ lastTotpStep: null }, { lastTotpStep: { lt: step } }] },
        data: { lastTotpStep: step },
      });
      if (claimed.count !== 1) return { ok: false, error: "INVALID" };
    } else if (!(await redeemRecoveryCode(user.id, second, ip))) {
      await registerFailedLogin(user.id, ip);
      return { ok: false, error: "INVALID" };
    }
    await writeAudit({ actorId: user.id, action: "ADMIN_LOGIN", entityType: "User", entityId: user.id, ip });
  }

  await db.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null } });
  return { ok: true, user: { id: user.id, role: user.role } };
}
