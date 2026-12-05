/**
 * Encryption-key rotation, step 2 of 3 (see docs/SECURITY.md):
 *   1. set the new DATA_ENCRYPTION_KEY and move the old value to DATA_ENCRYPTION_KEY_PREVIOUS, redeploy;
 *   2. npm run secrets:reencrypt   (with the same two variables in .env);
 *   3. when it prints failed=0, delete DATA_ENCRYPTION_KEY_PREVIOUS and redeploy.
 */
import { PrismaClient } from "@prisma/client";
import { parseEncryptionKey } from "../src/lib/auth/secret-box";
import { reencryptStoredSecrets } from "../src/lib/maintenance/reencrypt";

const current = process.env.DATA_ENCRYPTION_KEY;
if (!current) throw new Error("DATA_ENCRYPTION_KEY is not set");
const keys = [parseEncryptionKey(current)];
if (process.env.DATA_ENCRYPTION_KEY_PREVIOUS) keys.push(parseEncryptionKey(process.env.DATA_ENCRYPTION_KEY_PREVIOUS));

const db = new PrismaClient();
reencryptStoredSecrets(db, keys)
  .then((r) => {
    console.log(`Re-encryption finished: moved=${r.moved} failed=${r.failed}`);
    if (r.failed > 0) process.exitCode = 1;
  })
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
