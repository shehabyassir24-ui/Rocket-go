import { describe, expect, it, vi } from "vitest";
import { parseEnv } from "@/lib/env";

vi.mock("server-only", () => ({}));

const base = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  SESSION_SECRET: "s".repeat(40),
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"),
  NODE_ENV: "production",
};
const fields = (env: Record<string, string>) => {
  const r = parseEnv(env);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};

describe("production environment guards", () => {
  it("refuse console email, console OTP and a disabled robot check on a real domain", () => {
    expect(fields({ ...base, APP_URL: "https://rocket.example" })).toEqual(expect.arrayContaining(["OTP_PROVIDER", "EMAIL_PROVIDER", "CAPTCHA_PROVIDER"]));
  });
  it("PREVIEW_MODE relaxes them on a *.vercel.app address only", () => {
    expect(fields({ ...base, APP_URL: "https://rocket-eta.vercel.app", PREVIEW_MODE: "true" })).toEqual([]);
  });
  it("PREVIEW_MODE is refused on any other address, and the guards stay on", () => {
    const f = fields({ ...base, APP_URL: "https://rocket.example", PREVIEW_MODE: "true" });
    expect(f).toEqual(expect.arrayContaining(["PREVIEW_MODE", "EMAIL_PROVIDER", "CAPTCHA_PROVIDER"]));
  });
  it("a lookalike host does not count as vercel.app", () => {
    expect(fields({ ...base, APP_URL: "https://evil-vercel.app.example.com", PREVIEW_MODE: "true" })).toContain("PREVIEW_MODE");
  });
  it("refuses sending OTP over plaintext HTTP or credential-bearing URLs", () => {
    const cfg = { ...base, APP_URL: "https://rocket.example", OTP_PROVIDER: "http", SMS_API_TOKEN: "test-token", EMAIL_PROVIDER: "disabled", CAPTCHA_PROVIDER: "turnstile", TURNSTILE_SECRET_KEY: "test-secret", TURNSTILE_SITE_KEY: "test-site" };
    expect(fields({...cfg, SMS_API_URL:"http://sms.example.test/send"})).toContain("SMS_API_URL");
    expect(fields({...cfg, SMS_API_URL:"https://user:pass@sms.example.test/send"})).toContain("SMS_API_URL");
    expect(fields({...cfg, SMS_API_URL:"https://sms.example.test/send"})).toEqual([]);
  });
  it("a fully configured real deployment passes", () => {
    expect(
      fields({ ...base, APP_URL: "https://rocket.example", OTP_PROVIDER: "disabled", EMAIL_PROVIDER: "resend", RESEND_API_KEY: "re_12345678", EMAIL_FROM: "Rocket <no-reply@rocket.example>", CAPTCHA_PROVIDER: "turnstile", TURNSTILE_SECRET_KEY: "12345678", TURNSTILE_SITE_KEY: "12345678" }),
    ).toEqual([]);
  });
});

describe("R2 cutover settings", () => {
  const cfg = { ...base, APP_URL: "https://rocket-eta.vercel.app", PREVIEW_MODE: "true", STORAGE_PROVIDER: "r2", R2_ACCOUNT_ID: "a".repeat(32), R2_BUCKET: "rocket-private", R2_ACCESS_KEY_ID: "access", R2_SECRET_ACCESS_KEY: "secret" };
  it("requires credentials and validates account and bucket names", () => {
    expect(fields({ ...cfg, R2_SECRET_ACCESS_KEY: "", R2_ACCOUNT_ID: "bad.test/", R2_BUCKET: "../bucket" })).toEqual(expect.arrayContaining(["R2_SECRET_ACCESS_KEY", "R2_ACCOUNT_ID", "R2_BUCKET"]));
    expect(fields(cfg)).toEqual([]);
  });
  it("defaults to legacy reads and allows explicitly disabling them after migration", () => {
    const first = parseEnv(cfg), final = parseEnv({ ...cfg, R2_LEGACY_DATABASE_READS: "false" });
    expect(first.success && first.data.R2_LEGACY_DATABASE_READS).toBe(true);
    expect(final.success && final.data.R2_LEGACY_DATABASE_READS).toBe(false);
    expect(fields({ ...cfg, R2_LEGACY_DATABASE_READS: "yes" })).toContain("R2_LEGACY_DATABASE_READS");
  });
});
