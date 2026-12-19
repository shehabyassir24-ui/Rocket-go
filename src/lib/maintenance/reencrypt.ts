import type { PrismaClient } from "@prisma/client";
import { decryptWithKeys, encryptSecret } from "@/lib/auth/secret-box";

/**
 * Moves every stored secret (admin 2FA seeds, the push-notification private key) to keys[0].
 * Run after setting a new DATA_ENCRYPTION_KEY and putting the old one in DATA_ENCRYPTION_KEY_PREVIOUS;
 * once it reports zero failures the previous key can be deleted. Safe to run more than once.
 */
export async function reencryptStoredSecrets(db: PrismaClient, keys: readonly Buffer[]): Promise<{ moved: number; failed: number }> {
  const [current] = keys;
  if (!current) throw new Error("No encryption key configured");
  let moved = 0;
  let failed = 0;

  const users = await db.user.findMany({ where: { totpSecretEnc: { not: null } }, select: { id: true, totpSecretEnc: true } });
  for (const u of users) {
    try {
      const plain = decryptWithKeys(keys, u.totpSecretEnc!);
      await db.user.updateMany({ where: { id: u.id, totpSecretEnc: u.totpSecretEnc }, data: { totpSecretEnc: encryptSecret(current, plain) } });
      moved++;
    } catch {
      failed++;
    }
  }

  const rows = await db.pushKeys.findMany({ select: { id: true, privateKeyEnc: true } });
  for (const r of rows) {
    try {
      const plain = decryptWithKeys(keys, r.privateKeyEnc);
      await db.pushKeys.update({ where: { id: r.id }, data: { privateKeyEnc: encryptSecret(current, plain) } });
      moved++;
    } catch {
      failed++;
    }
  }
  return { moved, failed };
}
