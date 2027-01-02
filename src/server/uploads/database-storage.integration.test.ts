/** Database-backed private storage (real PostgreSQL). Uses its own table only. */
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { DatabaseStorage } from "./database-storage";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for integration tests");

const KEY = "product-images/abcdefgh12/123e4567-e89b-12d3-a456-426614174000.jpg";

describe("DatabaseStorage", () => {
  beforeEach(async () => {
    await db.storedFile.deleteMany();
  });

  it("stores bytes and reads them back unchanged", async () => {
    const store = new DatabaseStorage();
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0x00, 0x10, 0x80]);
    await store.put(KEY, bytes);
    expect(Array.from((await store.get(KEY))!)).toEqual(Array.from(bytes));
  });

  it("returns null for a missing key and never overwrites an existing one", async () => {
    const store = new DatabaseStorage();
    expect(await store.get(KEY)).toBeNull();
    await store.put(KEY, new Uint8Array([1]));
    await expect(store.put(KEY, new Uint8Array([2]))).rejects.toThrow();
    expect(Array.from((await store.get(KEY))!)).toEqual([1]);
  });

  it("refuses keys outside the allowed pattern", async () => {
    const store = new DatabaseStorage();
    await expect(store.put("../etc/passwd", new Uint8Array([1]))).rejects.toThrow("Invalid storage key");
    await expect(store.get("../etc/passwd")).rejects.toThrow("Invalid storage key");
  });
});

describe("DatabaseStorage online R2 cutover", () => {
  it("preserves old images and evidence, emits only R2 writes, then reclaims verified DB rows", async () => {
    const { migrateStorage, postgresLegacyFiles } = await import("@/lib/maintenance/storage-migration");
    const { MigratingStorage } = await import("./migrating-storage");
    const legacy = new DatabaseStorage();
    const rows = new Map<string, Uint8Array>();
    const remote = {
      put: async (key: string, bytes: Uint8Array) => { if (rows.has(key)) throw new Error("duplicate"); rows.set(key, bytes); },
      get: async (key: string) => rows.get(key) ?? null,
    };
    const second = "receipts/abcdefgh12/123e4567-e89b-12d3-a456-426614174001.png";
    const fresh = "shop-images/abcdefgh12/123e4567-e89b-12d3-a456-426614174002.webp";
    await db.storedFile.deleteMany();
    try {
      await legacy.put(KEY, new Uint8Array([1, 2, 3]));
      await legacy.put(second, new Uint8Array([255, 0, 1, 254]));
      const online = new MigratingStorage(remote, legacy);
      expect(await online.get(second)).toEqual(new Uint8Array([255, 0, 1, 254]));
      await online.put(fresh, new Uint8Array([4, 5, 6]));
      expect(await legacy.get(fresh)).toBeNull();
      const source = postgresLegacyFiles(db);
      expect(await migrateStorage(source, remote, "copy", { batchSize: 1 })).toMatchObject({ checked: 2, copied: 2, verified: 2 });
      expect(await migrateStorage(source, remote, "verify")).toMatchObject({ checked: 2, verified: 2, copied: 0 });
      expect(await db.storedFile.count()).toBe(2);
      expect(await migrateStorage(source, remote, "prune", { batchSize: 1 })).toMatchObject({ pruned: 2 });
      expect(await db.storedFile.count()).toBe(0);
      expect(await online.get(KEY)).toEqual(new Uint8Array([1, 2, 3]));
      expect(await online.get(second)).toEqual(new Uint8Array([255, 0, 1, 254]));
      expect(await online.get(fresh)).toEqual(new Uint8Array([4, 5, 6]));
    } finally {
      await db.storedFile.deleteMany();
    }
  });
});
