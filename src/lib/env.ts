import "server-only";
import path from "node:path";
import { z } from "zod";

/** An optional text setting: an empty value (common in hosting dashboards) counts as "not set". */
const optionalText = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().optional());
const optionalUrl = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().url().optional());
const flag = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().url(),
    APP_URL: z.string().url(),
    SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
    DATA_ENCRYPTION_KEY: z.string().refine((v) => Buffer.from(v, "base64").length === 32, "must decode to 32 bytes"),
    /** The key DATA_ENCRYPTION_KEY replaced, kept only while `npm run secrets:reencrypt` moves stored secrets to the new key. */
    DATA_ENCRYPTION_KEY_PREVIOUS: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().refine((v) => Buffer.from(v, "base64").length === 32, "must decode to 32 bytes").optional(),
    ),
    TRUST_PROXY: flag,

    /** Demo deployment on a *.vercel.app address: relaxes the real-provider requirements below. Refused anywhere else. */
    PREVIEW_MODE: flag,

    // Phone codes. "console" prints to the server log (development / preview only), "http" uses a generic SMS gateway.
    OTP_PROVIDER: z.enum(["console", "disabled", "http"]).default("console"),
    SMS_API_URL: optionalUrl,
    SMS_API_TOKEN: optionalText,
    SMS_SENDER: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().min(1).max(20).default("Rocket")),

    // Email codes (account activation, password reset).
    EMAIL_PROVIDER: z.enum(["console", "disabled", "resend"]).default("console"),
    RESEND_API_KEY: optionalText,
    EMAIL_FROM: optionalText,
    RESEND_TEMPLATE_VERIFY_ID: optionalText,
    RESEND_TEMPLATE_RESET_ID: optionalText,

    // "Not a robot" check on sign-up.
    CAPTCHA_PROVIDER: z.enum(["disabled", "turnstile"]).default("disabled"),
    TURNSTILE_SITE_KEY: optionalText,
    TURNSTILE_SECRET_KEY: optionalText,

    // Private storage for uploads (payment receipts, pictures). Never served by the web server.
    // "database" keeps files in PostgreSQL (fine for small deployments and hosts without a disk), "r2" uses Cloudflare R2,
    // "local" uses STORAGE_DIR (must be an absolute path on a persistent volume in production).
    STORAGE_PROVIDER: z.enum(["local", "database", "r2"]).optional(),
    STORAGE_DIR: z.string().min(1).default("./.private-storage"),
    // Preserve pre-cutover database-backed uploads until explicitly verified and migrated.
    R2_LEGACY_DATABASE_READS: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
    R2_ACCOUNT_ID: optionalText,
    R2_BUCKET: optionalText,
    R2_ACCESS_KEY_ID: optionalText,
    R2_SECRET_ACCESS_KEY: optionalText,

    // One-time first-administrator page, and the scheduler's bearer token. Both stay disabled until set.
    SETUP_TOKEN: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().min(16, "SETUP_TOKEN must be at least 16 characters").optional()),
    CRON_SECRET: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().min(16, "CRON_SECRET must be at least 16 characters").optional()),
  })
  .superRefine((env, ctx) => {
    const issue = (field: string, message: string) => ctx.addIssue({ code: "custom", path: [field], message });

    // Providers that need credentials.
    if (env.OTP_PROVIDER === "http") {
      if (!env.SMS_API_URL) issue("SMS_API_URL", "required when OTP_PROVIDER=http");
      else {
        try {
          const gateway = new URL(env.SMS_API_URL);
          if (gateway.protocol !== "https:" || gateway.username || gateway.password) issue("SMS_API_URL", "must be a credential-free HTTPS API URL");
        } catch { issue("SMS_API_URL", "invalid API URL"); }
      }
      if (!env.SMS_API_TOKEN) issue("SMS_API_TOKEN", "required when OTP_PROVIDER=http");
    }
    if (env.EMAIL_PROVIDER === "resend") {
      if (!env.RESEND_API_KEY) issue("RESEND_API_KEY", "required when EMAIL_PROVIDER=resend");
      if (!env.EMAIL_FROM) issue("EMAIL_FROM", "required when EMAIL_PROVIDER=resend");
    }
    if (env.CAPTCHA_PROVIDER === "turnstile") {
      if (!env.TURNSTILE_SITE_KEY) issue("TURNSTILE_SITE_KEY", "required when CAPTCHA_PROVIDER=turnstile");
      if (!env.TURNSTILE_SECRET_KEY) issue("TURNSTILE_SECRET_KEY", "required when CAPTCHA_PROVIDER=turnstile");
    }
    if (env.STORAGE_PROVIDER === "r2") {
      for (const key of ["R2_ACCOUNT_ID", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"] as const) {
        if (!env[key]) issue(key, "required when STORAGE_PROVIDER=r2");
      }
      if (env.R2_ACCOUNT_ID && !/^[0-9a-f]{32}$/i.test(env.R2_ACCOUNT_ID)) issue("R2_ACCOUNT_ID", "must be a 32-character hexadecimal account ID");
      if (env.R2_BUCKET && !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(env.R2_BUCKET)) issue("R2_BUCKET", "invalid bucket name");
    }
    if (env.STORAGE_PROVIDER === "local" && env.NODE_ENV === "production" && !path.isAbsolute(env.STORAGE_DIR)) {
      issue("STORAGE_DIR", "STORAGE_DIR must be an absolute path on a persistent volume in production");
    }

    if (env.NODE_ENV !== "production") return;
    if (!env.APP_URL.startsWith("https://")) issue("APP_URL", "APP_URL must use https in production");

    // PREVIEW_MODE is honoured only on a *.vercel.app address (a lookalike host does not count).
    let onVercelApp = false;
    try {
      onVercelApp = new URL(env.APP_URL).hostname.toLowerCase().endsWith(".vercel.app");
    } catch {
      /* APP_URL is already reported as invalid */
    }
    if (env.PREVIEW_MODE && !onVercelApp) issue("PREVIEW_MODE", "PREVIEW_MODE is only allowed on a *.vercel.app address");
    const relaxed = env.PREVIEW_MODE && onVercelApp;
    if (!relaxed) {
      if (env.OTP_PROVIDER === "console") issue("OTP_PROVIDER", "console OTP sender is not allowed in production");
      if (env.EMAIL_PROVIDER === "console") issue("EMAIL_PROVIDER", "console email sender is not allowed in production");
      if (env.CAPTCHA_PROVIDER === "disabled") issue("CAPTCHA_PROVIDER", "the robot check must be enabled in production");
    }
  });

export type Env = z.infer<typeof schema>;

/** Validates a set of variables without caching (used by getEnv and by tests). */
export function parseEnv(source: Record<string, string | undefined>) {
  return schema.safeParse(source);
}

let cached: Env | undefined;

/** Validated server environment. Fails fast with a clear message instead of running misconfigured. */
export function getEnv(): Env {
  if (cached) return cached;
  const parsed = parseEnv(process.env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid environment configuration: ${fields}`);
  }
  cached = parsed.data;
  return cached;
}
