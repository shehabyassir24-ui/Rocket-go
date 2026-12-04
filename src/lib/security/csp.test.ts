import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildCsp, REACT_HIDDEN_SEGMENT_STYLE_HASH } from "./csp";

describe("buildCsp (production)", () => {
  const csp = buildCsp({ nonce: "abc123", isDev: false });

  it("allows scripts only from self and the request nonce", () => {
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toContain("unsafe-inline");
  });

  it("allows no inline style except React's hidden streaming segment (display:none)", () => {
    expect(csp).toContain(`style-src 'self' 'nonce-abc123' 'unsafe-hashes' '${REACT_HIDDEN_SEGMENT_STYLE_HASH}';`);
    expect(REACT_HIDDEN_SEGMENT_STYLE_HASH).toBe(`sha256-${createHash("sha256").update("display:none").digest("base64")}`);
  });

  it("blocks framing, plugins and base-tag hijacking", () => {
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
  });

  it("embeds nothing except the robot-check widget", () => {
    expect(csp).toContain("frame-src https://challenges.cloudflare.com;");
    expect(csp).toContain("connect-src 'self' https://challenges.cloudflare.com");
  });

  it("upgrades insecure requests", () => {
    expect(csp).toContain("upgrade-insecure-requests");
  });
});

describe("buildCsp (development)", () => {
  it("only relaxes what Next.js dev tooling needs", () => {
    const csp = buildCsp({ nonce: "x", isDev: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).not.toContain("upgrade-insecure-requests");
    expect(csp).toContain("frame-ancestors 'none'");
  });
});
