import { describe, expect, it, vi } from "vitest";
import { R2Storage } from "./r2-storage";

const KEY = "receipts/abcdefgh12/123e4567-e89b-12d3-a456-426614174000.jpg";
const budget = { reserve: async () => {} };
const config = { accountId: "acc123", bucket: "rocket-private", accessKeyId: "AKID", secretAccessKey: "SECRET" };

describe("R2Storage", () => {
  it("signs PUT/GET to the private bucket endpoint and maps 404 to null", async () => {
    const calls: { url: string; method: string; headers: Record<string, string>; body?: Uint8Array }[] = [];
    const store = new R2Storage(
      config,
      budget,
      async (url, init) => {
        calls.push({ url, method: init.method, headers: init.headers, body: init.body });
        return init.method === "GET" ? { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) } : { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(0) };
      },
      () => new Date("2026-10-31T12:00:00Z"),
    );
    await store.put(KEY, Uint8Array.from([1, 2, 3]));
    expect(await store.get(KEY)).toBeNull();
    expect(calls[0]!.url).toBe(`https://acc123.r2.cloudflarestorage.com/rocket-private/${KEY}`);
    expect(calls[0]!.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AKID\/20261031\/auto\/s3\/aws4_request, SignedHeaders=host;if-none-match;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
    expect(calls[0]!.headers["if-none-match"]).toBe("*");
    expect(calls[1]!.headers["if-none-match"]).toBeUndefined();
    expect(calls[0]!.headers["x-amz-date"]).toBe("20261031T120000Z");
    expect(JSON.stringify(calls)).not.toContain("SECRET");
  });

  it("rejects keys outside the allowed pattern and surfaces server errors", async () => {
    const store = new R2Storage(config, budget, async () => ({ ok: false, status: 500, arrayBuffer: async () => new ArrayBuffer(0) }));
    await expect(store.put("../etc/passwd", new Uint8Array(1))).rejects.toThrow("Invalid storage key");
    await expect(store.put(KEY, new Uint8Array(1))).rejects.toThrow("R2 put failed (500)");
    await expect(store.get(KEY)).rejects.toThrow("R2 get failed (500)");
  });
  it("uses a conditional PUT and rejects a collision without overwriting", async () => {
    const fetcher = vi.fn(async (_url: string, init: { headers: Record<string, string> }) => {
      expect(init.headers["if-none-match"]).toBe("*");
      return { ok: false, status: 412, arrayBuffer: async () => new ArrayBuffer(0) };
    });
    const store = new R2Storage(config, budget, fetcher);
    await expect(store.put(KEY, new Uint8Array([1]))).rejects.toThrow("R2 put failed (412)");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("reads exact object bytes and signs probe cleanup", async () => {
    const payload = Uint8Array.from([0, 127, 255]);
    const fetcher = vi.fn(async (_url: string, init: { method: string }) => ({
      ok: true, status: init.method === "DELETE" ? 204 : 200, arrayBuffer: async () => payload.buffer,
    }));
    const store = new R2Storage(config, budget, fetcher);
    expect(await store.get(KEY)).toEqual(payload);
    await store.delete(KEY);
    expect(fetcher.mock.calls.map(c => c[1].method)).toEqual(["GET", "DELETE"]);
  });

  it("never calls R2 when the budget reservation fails", async () => {
    const reserve = vi.fn(async () => { throw new Error("budget exhausted"); });
    const fetcher = vi.fn(async () => ({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(0) }));
    const store = new R2Storage(config, { reserve }, fetcher);
    await expect(store.put(KEY, new Uint8Array([1,2,3]))).rejects.toThrow("budget exhausted");
    await expect(store.get(KEY)).rejects.toThrow("budget exhausted");
    await expect(store.delete(KEY)).rejects.toThrow("budget exhausted");
    expect(reserve.mock.calls).toEqual([["PUT",3],["GET",0],["DELETE",0]]);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
