import { describe, expect, it, vi } from "vitest";
import { migrateStorage, type LegacyFile, type LegacyFiles } from "./storage-migration";
import type { PrivateStorage } from "@/server/uploads/storage";

const files: LegacyFile[] = [1, 2, 3].map(n => ({ key: `receipts/abcdefgh12/123e4567-e89b-12d3-a456-42661417400${n}.jpg`, bytes: new Uint8Array([n, 0, 255]) }));
function setup() {
  const legacy = new Map(files.map(f => [f.key, f]));
  const objects = new Map<string, Uint8Array>();
  const source: LegacyFiles = {
    page: vi.fn(async (after, take) => [...legacy.values()].filter(f => !after || f.key > after).slice(0, take)),
    remove: vi.fn(async file => legacy.delete(file.key)),
  };
  const target: PrivateStorage = {
    get: vi.fn(async key => objects.get(key) ?? null),
    put: vi.fn(async (key, bytes) => { if (objects.has(key)) throw new Error("Already exists"); objects.set(key, bytes); }),
  };
  return { legacy, objects, source, target };
}

describe("database to R2 migration", () => {
  it("copies in bounded pages, verifies original bytes, and is repeatable without overwrites or deletion", async () => {
    const { source, target, objects, legacy } = setup();
    expect(await migrateStorage(source, target, "copy", { batchSize: 1 })).toEqual({ checked: 3, copied: 3, verified: 3, pruned: 0, bytes: 9 });
    expect(objects.size).toBe(3);
    expect(legacy.size).toBe(3);
    expect(await migrateStorage(source, target, "copy")).toMatchObject({ copied: 0, verified: 3 });
    expect(target.put).toHaveBeenCalledTimes(3);
    expect(source.remove).not.toHaveBeenCalled();
  });
  it("refuses to overwrite an existing conflicting object", async () => {
    const { source, target, objects, legacy } = setup();
    objects.set(files[0]!.key, new Uint8Array([0]));
    await expect(migrateStorage(source, target, "copy")).rejects.toThrow("checksum mismatch");
    expect(target.put).not.toHaveBeenCalled();
    expect(legacy.size).toBe(3);
  });
  it("does not trust a successful PUT without a matching read-back", async () => {
    const { source, target, objects, legacy } = setup();
    vi.mocked(target.put).mockImplementation(async () => {});
    await expect(migrateStorage(source, target, "copy")).rejects.toThrow("checksum mismatch");
    expect(objects.size).toBe(0);
    expect(legacy.size).toBe(3);
    expect(source.remove).not.toHaveBeenCalled();
  });
  it("verify never creates, deletes, or modifies files", async () => {
    const { source, target, legacy } = setup();
    await expect(migrateStorage(source, target, "verify")).rejects.toThrow("checksum mismatch");
    expect(target.put).not.toHaveBeenCalled();
    expect(legacy.size).toBe(3);
  });
  it("prunes only checked source rows without cursor skips", async () => {
    const { source, target, legacy, objects } = setup();
    await migrateStorage(source, target, "copy");
    expect(await migrateStorage(source, target, "prune", { batchSize: 1 })).toMatchObject({ checked: 3, pruned: 3, verified: 3 });
    expect(legacy.size).toBe(0);
    expect(objects.size).toBe(3);
  });
  it("never prunes a missing or corrupted target", async () => {
    const { source, target, legacy, objects } = setup();
    await migrateStorage(source, target, "copy");
    objects.delete(files[0]!.key);
    await expect(migrateStorage(source, target, "prune")).rejects.toThrow("checksum mismatch");
    expect(legacy.size).toBe(3);
    expect(source.remove).not.toHaveBeenCalled();
  });
  it("aborts on a network error and preserves the source", async () => {
    const { source, target, legacy } = setup();
    vi.mocked(target.get).mockRejectedValueOnce(new Error("timeout"));
    await expect(migrateStorage(source, target, "copy")).rejects.toThrow("timeout");
    expect(legacy.size).toBe(3);
  });
  it("stops on invalid legacy keys and refuses unbounded batches", async () => {
    const { source, target } = setup();
    vi.mocked(source.page).mockResolvedValueOnce([{ key: "../secret", bytes: new Uint8Array(1) }]);
    await expect(migrateStorage(source, target, "copy")).rejects.toThrow("Invalid legacy");
    expect(target.get).not.toHaveBeenCalled();
    await expect(migrateStorage(source, target, "copy", { batchSize: 500 })).rejects.toThrow("Invalid batch");
  });
});
