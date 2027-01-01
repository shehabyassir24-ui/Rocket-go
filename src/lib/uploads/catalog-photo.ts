/** Shared image policy for customer-facing cards (not payment evidence or catalog documents). */
export const PHOTO_PRESETS = {
  product: { width: 768, height: 768, maxBytes: 180 * 1024 },
  shop: { width: 960, height: 540, maxBytes: 180 * 1024 },
} as const;
export type PhotoKind = keyof typeof PHOTO_PRESETS;
export const MAX_SOURCE_PHOTO_BYTES = 25 * 1024 * 1024;
