import { randomBytes } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { decryptSecret, encryptSecret } from "@/lib/auth/secret-box";
import { reencryptStoredSecrets } from "./reencrypt";

const db = new PrismaClient();
afterAll(() => db.$disconnect());

describe("encryption key rotation", () => {
  it("moves admin 2FA seeds from the previous key to the new one", async () => {
    const oldKey = randomBytes(32);
    const newKey = randomBytes(32);
    const seed = randomBytes(20);
    const phone = `+2010${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
    const user = await db.user.create({ data: { phone, name: "مفتاح", passwordHash: "x", role: "ADMIN", status: "ACTIVE", totpSecretEnc: encryptSecret(oldKey, seed) } });
    await db.pushKeys.deleteMany();

    const result = await reencryptStoredSecrets(db, [newKey, oldKey]);
    expect(result.failed).toBe(0);
    const after = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(decryptSecret(newKey, after.totpSecretEnc!).equals(seed)).toBe(true);
    expect(() => decryptSecret(oldKey, after.totpSecretEnc!)).toThrow();

    // Rows written with another key are reported, not destroyed.
    await db.user.update({ where: { id: user.id }, data: { totpSecretEnc: encryptSecret(randomBytes(32), seed) } });
    const again = await reencryptStoredSecrets(db, [newKey]);
    expect(again.failed).toBeGreaterThanOrEqual(1);
    await db.user.delete({ where: { id: user.id } });
  });
});
