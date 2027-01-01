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
