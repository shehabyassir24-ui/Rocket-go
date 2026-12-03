import "server-only";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { getEnv } from "@/lib/env";
import { consumeRateLimit } from "@/lib/rate-limit";
import { normalizeEgyptPhone } from "@/lib/auth/phone";
import { checkPasswordStrength, hashPassword, verifyPassword } from "@/lib/auth/password";
import { encryptSecret, parseEncryptionKey } from "@/lib/auth/secret-box";
import { base32Encode, generateTotpSecret, otpauthUri } from "@/lib/auth/totp";
import { normalizeEmail } from "@/lib/auth/email";
import { cleanDisplayName } from "@/server/auth/change-name";

/** The authenticator key, returned once so the page can show it; it is stored only encrypted. */
export type AuthenticatorKey = { key: string; uri: string };

export type BootstrapResult =
  | { ok: true; created: boolean; authenticator: AuthenticatorKey }
  | { ok: false; error: "DISABLED" | "ALREADY_SETUP" | "RATE_LIMITED" | "WRONG_TOKEN" | "INVALID_PHONE" | "INVALID_EMAIL" | "INVALID_NAME" | "WEAK_PASSWORD" | "SHORT_PASSWORD" | "WRONG_PASSWORD" };

const ADVISORY_LOCK_KEY = 727_001;

/**
 * The one-time page is available only while SETUP_TOKEN is set AND either no administrator exists yet, or an
 * administrator still has no authenticator key (created before keys were issued, so they cannot sign in).
 */
export async function isSetupOpen(): Promise<boolean> {
  if (!getEnv().SETUP_TOKEN) return false;
  const [admins, withoutKey] = await Promise.all([db.user.count({ where: { role: "ADMIN" } }), db.user.count({ where: { role: "ADMIN", totpSecretEnc: null } })]);
  return admins === 0 || withoutKey > 0;
}

function newAuthenticator(account: string): { enc: string } & AuthenticatorKey {
  const secret = generateTotpSecret();
  return { enc: encryptSecret(parseEncryptionKey(getEnv().DATA_ENCRYPTION_KEY), secret), key: base32Encode(secret), uri: otpauthUri(account, secret) };
}

function sameToken(given: string, wanted: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(wanted);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Creates the FIRST administrator (a super admin) and issues their authenticator key; admin sign-in needs the password
 * plus the app's 6-digit code. Needs the deployment's SETUP_TOKEN, refuses once any administrator exists (serialized by a
 * database lock, so two concurrent submissions create one), and is rate-limited per address.
 *
 * If the email belongs to an existing administrator who has no key yet, it issues their key instead, but only with
 * that administrator's correct password (the token alone is not enough). Administrators who already have a key are
 * never touched here.
 */
export async function createFirstAdmin(input: { token: string; email: string; phone: string; name: string; password: string }, ip: string): Promise<BootstrapResult> {
  const env = getEnv();
  if (!env.SETUP_TOKEN) return { ok: false, error: "DISABLED" };
  if (!(await consumeRateLimit(`setup:ip:${ip}`, 10, 600))) return { ok: false, error: "RATE_LIMITED" };
  if (!sameToken(input.token, env.SETUP_TOKEN)) return { ok: false, error: "WRONG_TOKEN" };
  const email = normalizeEmail(input.email);
  if (!email) return { ok: false, error: "INVALID_EMAIL" };

  // An existing administrator without a key: issue it, after checking their own password.
  const existing = await db.user.findFirst({ where: { role: "ADMIN", email } });
  if (existing) {
    if (existing.totpSecretEnc) return { ok: false, error: "ALREADY_SETUP" };
    if (!(await verifyPassword(input.password, existing.passwordHash))) return { ok: false, error: "WRONG_PASSWORD" };
    const auth = newAuthenticator(email);
    const claimed = await db.user.updateMany({ where: { id: existing.id, totpSecretEnc: null }, data: { totpSecretEnc: auth.enc, lastTotpStep: null } });
    if (claimed.count !== 1) return { ok: false, error: "ALREADY_SETUP" };
    await writeAudit({ actorId: null, action: "ADMIN_AUTHENTICATOR_ISSUED", entityType: "User", entityId: existing.id, after: { via: "setup-page" }, ip });
    return { ok: true, created: false, authenticator: { key: auth.key, uri: auth.uri } };
  }

  const phone = normalizeEgyptPhone(input.phone);
  if (!phone) return { ok: false, error: "INVALID_PHONE" };
  const name = cleanDisplayName(input.name);
  if (!name) return { ok: false, error: "INVALID_NAME" };
  if (input.password.length < 12) return { ok: false, error: "SHORT_PASSWORD" };
  if (checkPasswordStrength(input.password, phone) !== null) return { ok: false, error: "WEAK_PASSWORD" };

  const passwordHash = await hashPassword(input.password);
  const auth = newAuthenticator(email);
  const created = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ADVISORY_LOCK_KEY})`;
    if ((await tx.user.count({ where: { role: "ADMIN" } })) > 0) return false;
    const admin = await tx.user.create({
      data: { phone, email, name, role: "ADMIN", status: "ACTIVE", isSuperAdmin: true, phoneVerifiedAt: new Date(), emailVerifiedAt: new Date(), passwordHash, totpSecretEnc: auth.enc },
    });
    await writeAudit({ actorId: null, action: "ADMIN_CREATED", entityType: "User", entityId: admin.id, after: { phone, email, name, via: "setup-page" } }, tx);
    return true;
  });
  if (!created) return { ok: false, error: "ALREADY_SETUP" };
  return { ok: true, created: true, authenticator: { key: auth.key, uri: auth.uri } };
}
