import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { pickEffective } from "@/lib/effective";
import {
  SETTING_DEFINITIONS,
  validateSettingValue,
  type IntSettingDefinition,
  type SettingKey,
  type SettingValue,
} from "@/lib/settings-registry";

interface CachedVersion {
  effectiveFrom: Date;
  createdAt: Date;
  value: number | null;
}

const CACHE_MS = 30_000;
const cache = new Map<string, { versions: CachedVersion[]; expiresAt: number }>();

type Client = Prisma.TransactionClient | typeof db;

async function loadVersions(key: SettingKey, definition: IntSettingDefinition, client: Client): Promise<CachedVersion[]> {
  // Transactions must never acquire a second pool connection or cache uncommitted settings.
  const shared = client === db;
  const hit = shared ? cache.get(key) : undefined;
  if (hit && hit.expiresAt > Date.now()) return hit.versions;

  const rows = await client.platformSettingVersion.findMany({
    where: { key },
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
    take: 200,
  });
  // A stored value that fails validation is ignored, so a bad row can never weaken a setting.
  const versions = rows.flatMap((row) => {
    const value = (row.value as { v?: unknown } | null)?.v ?? null;
    return validateSettingValue(definition, value) ? [{ effectiveFrom: row.effectiveFrom, createdAt: row.createdAt, value }] : [];
  });
  if (shared) cache.set(key, { versions, expiresAt: Date.now() + CACHE_MS });
  return versions;
}

/** The value in force at time `at`: newest version already effective, else the safe default. */
export async function getSettingAt<K extends SettingKey>(key: K, at: Date, client: Client = db): Promise<SettingValue<K>> {
  const definition: IntSettingDefinition = SETTING_DEFINITIONS[key];
  const version = pickEffective(await loadVersions(key, definition, client), at);
  return (version ? version.value : definition.default) as SettingValue<K>;
}

export function getSetting<K extends SettingKey>(key: K, client: Client = db): Promise<SettingValue<K>> {
  return getSettingAt(key, new Date(), client);
}

/** Called after an admin saves. Other server instances pick the change up within CACHE_MS. */
export function invalidateSettingsCache(): void {
  cache.clear();
}
