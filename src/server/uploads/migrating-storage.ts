import type { PrivateStorage } from "./storage";

/**
 * During the database -> R2 cutover, only R2 receives new uploads. Immutable
 * legacy keys that have not been copied yet remain readable from PostgreSQL.
 * Do not mask R2 authorization/network errors or write files to the database
 * when R2 is unavailable.
 */
export class MigratingStorage implements PrivateStorage {
  constructor(private readonly primary: PrivateStorage, private readonly legacy: PrivateStorage) {}

  put(key: string, bytes: Uint8Array): Promise<void> {
    return this.primary.put(key, bytes);
  }

  async get(key: string): Promise<Uint8Array | null> {
    const bytes = await this.primary.get(key);
    return bytes ?? (key.startsWith("product-videos/") ? null : this.legacy.get(key));
  }
}
