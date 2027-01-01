/**
 * Operator-only database -> R2 migration. Run locally with a protected .env.
 * Never run automatically on deploy/cron or log credentials/individual file keys.
 */
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { R2Storage } from "../src/server/uploads/r2-storage";
import { migrateStorage, postgresLegacyFiles } from "../src/lib/maintenance/storage-migration";
import { sha256Hex } from "../src/lib/storage/sigv4";

async function main() {
  const [mode = "report", confirmation, extra] = process.argv.slice(2);
  if (!["report", "probe", "copy", "verify", "prune"].includes(mode) || extra || (mode !== "prune" && confirmation)) throw new Error("Usage: storage:migrate [report|probe|copy|verify|prune]");
  if (mode === "prune" && (confirmation !== "--confirmed-backup-and-r2-cutover" || process.env.STORAGE_PROVIDER !== "r2")) throw new Error("Prune requires a verified backup, completed R2 cutover and explicit confirmation");
  if (mode !== "report") {
    for (const name of ["R2_ACCOUNT_ID", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]) {
      if (!process.env[name]?.trim()) throw new Error(`Missing ${name}`);
    }
    if (!/^[0-9a-f]{32}$/i.test(process.env.R2_ACCOUNT_ID!) || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(process.env.R2_BUCKET!)) throw new Error("Invalid R2 account or bucket identifier");
  }
  const r2 = new R2Storage({ accountId: process.env.R2_ACCOUNT_ID!, bucket: process.env.R2_BUCKET!, accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! });
  if (mode === "probe") {
    const key = `receipts/migrationprobe/${randomUUID()}.png`;
    const bytes = Buffer.from("rocket-private-storage-connectivity-probe");
    await r2.put(key, bytes);
    try {
      const read = await r2.get(key);
      if (!read || sha256Hex(read) !== sha256Hex(bytes)) throw new Error("R2 probe checksum mismatch");
    } finally {
      await r2.delete(key);
    }
    if (await r2.get(key) !== null) throw new Error("R2 probe was not removed");
    console.log("R2 private write/read/delete probe passed");
    return;
  }
  if (!process.env.DATABASE_URL) throw new Error("Missing DATABASE_URL");
  const db = new PrismaClient();
  try {
    const report = async () => {
      const [row] = await db.$queryRaw<{ files: bigint; payload_bytes: bigint; database_bytes: bigint; stored_file_bytes: bigint }[]>`
        SELECT (SELECT count(*) FROM "StoredFile") AS files,
               (SELECT coalesce(sum(octet_length(bytes)),0) FROM "StoredFile") AS payload_bytes,
               pg_database_size(current_database()) AS database_bytes,
               pg_total_relation_size('"StoredFile"') AS stored_file_bytes
      `;
      console.log(JSON.stringify(row, (_key, value) => typeof value === "bigint" ? value.toString() : value));
    };
    if (mode === "report") return await report();
    const source = postgresLegacyFiles(db);
    // Verify the entire set before removing any row; verify each again before deletion.
    if (mode === "prune") console.log("Pre-prune verification:", await migrateStorage(source, r2, "verify"));
    const counts = await migrateStorage(source, r2, mode as "copy" | "verify" | "prune", { progress: (counts) => console.log(JSON.stringify(counts)) });
    console.log("Finished:", JSON.stringify(counts));
    await report();
  } finally {
    await db.$disconnect();
  }
}
main().catch((error) => {
  // Prisma/network diagnostics may include connection details; never dump them into shared logs.
  const safe = /^(Usage: storage:migrate|Prune requires|Missing (R2_ACCOUNT_ID|R2_BUCKET|R2_ACCESS_KEY_ID|R2_SECRET_ACCESS_KEY|DATABASE_URL)$|Invalid R2 account|R2 (put|get|delete) failed \(\d+\)$|R2 probe|Invalid legacy file key|Object missing or checksum mismatch|Legacy row changed)/;
  const message = error instanceof Error && safe.test(error.message) ? error.message : "Storage command failed; inspect the protected local environment";
  console.error(message);
  process.exitCode = 1;
});
