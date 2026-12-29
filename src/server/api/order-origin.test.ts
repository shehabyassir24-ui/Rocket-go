import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkMutation, checkOrigin } from "./http";

vi.mock("@/lib/env", () => ({ getEnv: () => ({ APP_URL: "https://rocket-go-nu.vercel.app" }) }));
vi.mock("@/server/auth/session", () => ({ getCurrentSession: vi.fn() }));

afterEach(() => vi.unstubAllEnvs());

function request(origin?: string) {
  return new NextRequest("https://www.rocket-go.online/api/v1/wanted/example/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) },
  });
}

describe("order chat and image uploads", () => {
  it("accepts the production shop origin and no other origin", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    const sameSite = request("https://www.rocket-go.online");
    expect(checkMutation(sameSite)).toBeNull();
    expect(checkOrigin(sameSite)).toBeNull();
    for (const other of [undefined, "https://rocket-go-nu.vercel.app", "https://unrelated.example"]) {
      expect(checkMutation(request(other))?.status).toBe(403);
    }
  });

  it("does not change the configured origin in preview", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(checkMutation(request("https://rocket-go-nu.vercel.app"))).toBeNull();
    expect(checkMutation(request("https://www.rocket-go.online"))?.status).toBe(403);
  });
});
