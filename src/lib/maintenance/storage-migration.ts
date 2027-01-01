import type { PrismaClient } from "@prisma/client";
import { sha256Hex } from "@/lib/storage/sigv4";
import { STORAGE_KEY_PATTERN } from "@/lib/uploads/image-sniff";
import type { PrivateStorage } from "@/server/uploads/storage";

export interface LegacyFile {
  key: string;
  bytes: Uint8Array;
}
export interface LegacyFiles {
  page(after: string | undefined, take: number): Promise<LegacyFile[]>;
  /** Must only remove the exact immutable row that was verified. */
  remove(file: LegacyFile): Promise<boolean>;
}

export type MigrationMode = "copy" | "verify" | "prune";

function identical(a: Uint8Array, b: Uint8Array | null): boolean {
  return b !== null && a.length === b.length && sha256Hex(a) === sha256Hex(b);
}

/** The migration never changes object keys or payment evidence, and never overwrites existing objects. */
export async function migrateStorage(source: LegacyFiles, target: PrivateStorage, mode: MigrationMode, options: { batchSize?: number; progress?: (counts: Readonly<MigrationCounts>) => void } = {}): Promise<MigrationCounts> {
  const batchSize = options.batchSize ?? 20;
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 50) throw new Error("Invalid batch size");
  const counts = { checked: 0, copied: 0, verified: 0, pruned: 0, bytes: 0 };
  let after: string | undefined;
  for (;;) {
    const page = await source.page(after, batchSize);
    if (!page.length) return counts;
    for (const file of page) {
      if (!STORAGE_KEY_PATTERN.test(file.key)) throw new Error("Invalid legacy file key; migration stopped");
      counts.checked++;
      let stored = await target.get(file.key);
      if (stored === null && mode === "copy") {
        await target.put(file.key, file.bytes);
        counts.copied++;
        stored = await target.get(file.key);
      }
      // A missing/mismatching object (even after a successful PUT) is a hard error.
      if (!identical(file.bytes, stored)) throw new Error(`Object missing or checksum mismatch at record ${counts.checked}; migration stopped`);
      counts.verified++;
      counts.bytes += file.bytes.length;
      if (mode === "prune") {
        if (!(await source.remove(file))) throw new Error("Legacy row changed; pruning stopped");
        counts.pruned++;
      }
      after = file.key;
    }
    options.progress?.({ ...counts });
  }
}

export interface MigrationCounts {
  checked: number;
  copied: number;
  verified: number;
  pruned: number;
  bytes: number;
}

/** Keyset pagination remains valid when a previous row has been removed. */
export function postgresLegacyFiles(db: Pick<PrismaClient, "storedFile">): LegacyFiles {
  return {
    page: (after, take) => db.storedFile.findMany({ where: after ? { key: { gt: after } } : {}, orderBy: { key: "asc" }, take, select: { key: true, bytes: true } }),
    remove: async (file) => (await db.storedFile.deleteMany({ where: { key: file.key, bytes: { equals: new Uint8Array(file.bytes) } } })).count === 1,
  };
}
