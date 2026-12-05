import "server-only";
import { getEnv } from "@/lib/env";
import { decryptWithKeys, encryptSecret, parseEncryptionKey } from "@/lib/auth/secret-box";

/** The current key, then the previous one while a rotation is in progress. New data is always encrypted with the current key. */
export function encryptionKeys(): Buffer[] {
  const env = getEnv();
  const keys = [parseEncryptionKey(env.DATA_ENCRYPTION_KEY)];
  if (env.DATA_ENCRYPTION_KEY_PREVIOUS) keys.push(parseEncryptionKey(env.DATA_ENCRYPTION_KEY_PREVIOUS));
  return keys;
}

export const encryptStored = (plaintext: Buffer): string => encryptSecret(encryptionKeys()[0]!, plaintext);
export const decryptStored = (payload: string): Buffer => decryptWithKeys(encryptionKeys(), payload);
