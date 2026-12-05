import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: vi.fn() }));
const { pickClientIp } = await import("./client-ip");

const from = (h: Record<string, string>) => (name: string) => h[name] ?? null;

describe("pickClientIp", () => {
  it("ignores forwarded headers when nothing trusted sets them", () => {
    expect(pickClientIp(from({ "x-forwarded-for": "1.2.3.4" }), false, false)).toBe("unknown");
  });
  it("reads the platform's x-real-ip on Vercel", () => {
    expect(pickClientIp(from({ "x-real-ip": "41.33.1.2", "x-forwarded-for": "9.9.9.9" }), true, false)).toBe("41.33.1.2");
  });
  it("prefers x-vercel-forwarded-for, which a proxy in front cannot overwrite", () => {
    expect(pickClientIp(from({ "x-vercel-forwarded-for": "41.33.1.9", "x-real-ip": "41.33.1.2" }), true, false)).toBe("41.33.1.9");
  });
  it("uses the first X-Forwarded-For entry behind a trusted proxy", () => {
    expect(pickClientIp(from({ "x-forwarded-for": "2001:db8::1, 10.0.0.1" }), false, true)).toBe("2001:db8::1");
  });
  it("rejects anything that is not an IP address", () => {
    expect(pickClientIp(from({ "x-real-ip": "<script>" }), true, false)).toBe("unknown");
  });
});
