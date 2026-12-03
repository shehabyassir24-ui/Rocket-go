/**
 * Creates the main administrator. Admins are never created through the public site.
 *
 *   ADMIN_PASSWORD='a-long-unique-password' npm run admin:create -- --email you@example.com --phone 01012345678 --name "Your Name"
 *
 * Prints the authenticator key ONCE: add it to Google/Microsoft Authenticator right away. Admin sign-in needs the
 * password plus the 6-digit code from that app.
 *
 * Lost the authenticator, or an admin created before keys were printed? Issue a new key (the old one stops working):
 *
 *   npm run admin:create -- --reset-authenticator --email you@example.com
 *
 * Only pure modules are imported here (no "server-only" code) so it can run outside Next.js.
 */
import { PrismaClient } from "@prisma/client";
import { normalizeEgyptPhone } from "../src/lib/auth/phone";
import { checkPasswordStrength, hashPassword } from "../src/lib/auth/password";
import { normalizeEmail } from "../src/lib/auth/email";
import { encryptSecret, parseEncryptionKey } from "../src/lib/auth/secret-box";
import { base32Encode, generateTotpSecret, otpauthUri } from "../src/lib/auth/totp";

/** A fresh authenticator key, encrypted for the database, plus what to show the person once. */
function newAuthenticator(account: string): { enc: string; key: string; uri: string } {
  const dataKey = process.env.DATA_ENCRYPTION_KEY;
  if (!dataKey) throw new Error("DATA_ENCRYPTION_KEY is not set (it must be the same value the site uses)");
  const secret = generateTotpSecret();
  return { enc: encryptSecret(parseEncryptionKey(dataKey), secret), key: base32Encode(secret), uri: otpauthUri(account, secret) };
}

function printAuthenticator(key: string, uri: string): void {
  console.log("\nAuthenticator key (shown ONCE, add it now to Google or Microsoft Authenticator):\n");
  console.log(`  ${key.replace(/(.{4})/g, "$1 ").trim()}\n`);
  console.log(`  or open this link on the phone: ${uri}\n`);
  console.log("Sign in with your email or phone, your password, and the 6-digit code from the app");
  console.log('(tap "حساب إدارة؟ أضف رمز المصادقة" on the login page). Then create recovery codes from the admin account page.\n');
}

async function resetAuthenticator(email: string): Promise<void> {
  const db = new PrismaClient();
  try {
    const admin = await db.user.findFirst({ where: { email, role: "ADMIN" } });
    if (!admin) throw new Error("No administrator with this email");
    const auth = newAuthenticator(email);
    await db.user.update({ where: { id: admin.id }, data: { totpSecretEnc: auth.enc, lastTotpStep: null } });
    await db.auditLog.create({ data: { actorId: null, action: "ADMIN_AUTHENTICATOR_RESET", entityType: "User", entityId: admin.id } });
    printAuthenticator(auth.key, auth.uri);
  } finally {
    await db.$disconnect();
  }
}

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main() {
  if (process.argv.includes("--reset-authenticator")) {
    const email = normalizeEmail(arg("email") ?? "");
    if (!email) throw new Error("--email must be a valid email address");
    return resetAuthenticator(email);
  }
  const phone = normalizeEgyptPhone(arg("phone") ?? "");
  const name = arg("name")?.trim();
  const password = process.env.ADMIN_PASSWORD ?? "";
  const email = normalizeEmail(arg("email") ?? "");

  if (!email) throw new Error("--email must be a valid email address");
  if (!phone) throw new Error("--phone must be a valid Egyptian mobile number");
  if (!name || name.length < 2) throw new Error("--name is required");
  const problem = checkPasswordStrength(password, phone);
  if (problem) throw new Error(`ADMIN_PASSWORD rejected: ${problem}. Use a long, unique password.`);
  if (password.length < 12) throw new Error("ADMIN_PASSWORD must be at least 12 characters for administrators");

  const db = new PrismaClient();
  try {
    if (await db.user.findFirst({ where: { OR: [{ phone }, { email }] } })) throw new Error("A user with this phone or email already exists");

    const auth = newAuthenticator(email);
    const admin = await db.user.create({
      data: {
        phone,
        email,
        name,
        role: "ADMIN",
        status: "ACTIVE",
        isSuperAdmin: true,
        phoneVerifiedAt: new Date(),
        emailVerifiedAt: new Date(),
        passwordHash: await hashPassword(password),
        totpSecretEnc: auth.enc,
      },
    });
    await db.auditLog.create({
      data: { actorId: null, action: "ADMIN_CREATED", entityType: "User", entityId: admin.id, after: { phone, email, name } },
    });

    console.log(`\nAdministrator created: ${email}`);
    printAuthenticator(auth.key, auth.uri);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
