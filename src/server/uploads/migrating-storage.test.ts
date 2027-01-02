import { describe, expect, it, vi } from "vitest";
import { MigratingStorage } from "./migrating-storage";
import type { PrivateStorage } from "./storage";

const key = "product-images/abcdefgh12/123e4567-e89b-12d3-a456-426614174000.jpg";
const bytes = new Uint8Array([1, 2, 3]);
function backend(value: Uint8Array | null): PrivateStorage {
  return { put: vi.fn(async () => {}), get: vi.fn(async () => value) };
}

describe("R2 transition", () => {
  it("writes new files exclusively to R2", async () => {
    const primary = backend(bytes), legacy = backend(null);
    await new MigratingStorage(primary, legacy).put(key, bytes);
    expect(primary.put).toHaveBeenCalledWith(key, bytes);
    expect(legacy.put).not.toHaveBeenCalled();
  });
  it("reads preexisting DB files until they are copied", async () => {
    const primary = backend(null), legacy = backend(bytes);
    expect(await new MigratingStorage(primary, legacy).get(key)).toEqual(bytes);
    expect(legacy.get).toHaveBeenCalledWith(key);
  });
  it("does not read DB when the R2 object exists", async () => {
    const primary = backend(bytes), legacy = backend(null);
    expect(await new MigratingStorage(primary, legacy).get(key)).toEqual(bytes);
    expect(legacy.get).not.toHaveBeenCalled();
  });
  it("does not silently use PostgreSQL when R2 is unavailable", async () => {
    const primary = { put: vi.fn(async () => { throw new Error("offline"); }), get: vi.fn(async () => { throw new Error("offline"); }) };
    const legacy = backend(bytes), storage = new MigratingStorage(primary, legacy);
    await expect(storage.put(key, bytes)).rejects.toThrow("offline");
    await expect(storage.get(key)).rejects.toThrow("offline");
    expect(legacy.get).not.toHaveBeenCalled();
    expect(legacy.put).not.toHaveBeenCalled();
  });
  it("never falls back to the database for videos", async () => {
    const primary = backend(null), legacy = backend(bytes);
    const video = "product-videos/abcdefgh12/123e4567-e89b-12d3-a456-426614174000.webm";
    expect(await new MigratingStorage(primary, legacy).get(video)).toBeNull();
    expect(legacy.get).not.toHaveBeenCalled();
  });
  it("reports a truly missing object", async () => {
    expect(await new MigratingStorage(backend(null), backend(null)).get(key)).toBeNull();
  });
});
