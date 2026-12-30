export type GeoPoint = { lat: number; lng: number };

export function validPoint(lat: unknown, lng: unknown): lat is number {
  return typeof lat === "number" && typeof lng === "number" &&
    Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

export function parsePoint(lat: string, lng: string): { ok: true; point: GeoPoint | null } | { ok: false } {
  if (!lat.trim() && !lng.trim()) return { ok: true, point: null };
  if (!lat.trim() || !lng.trim() || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(lat.trim()) || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(lng.trim())) return { ok: false };
  const a = Number(lat), b = Number(lng);
  return validPoint(a, b) ? { ok: true, point: { lat: a, lng: b } } : { ok: false };
}

/** Suppress stale scooter locations; stationary drivers refresh with fresh GPS readings. */
export const LIVE_LOCATION_MAX_AGE_MS = 90_000;
