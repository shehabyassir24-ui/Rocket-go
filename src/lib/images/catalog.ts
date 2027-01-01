// Only these sizes are accepted on the server, so a malicious request cannot create unlimited variants.
export const CATALOG_WIDTHS = { shop: [256, 320, 480, 640, 960], product: [96, 192, 288, 384, 576, 768] } as const;
export type CatalogImageKind = keyof typeof CATALOG_WIDTHS;
export const PUBLIC_IMAGE_CACHE = "public, max-age=86400, s-maxage=3600, stale-while-revalidate=60";
export const LEGACY_IMAGE_CACHE = "public, max-age=60, stale-while-revalidate=300";
const REVISION = /^[a-f0-9]{24}$/;

export interface CatalogImageRequest { width?: number; revision?: string }

/** Restrict the cache key space; legacy unversioned image URLs still work, including admin cache busters. */
export function parseCatalogImageRequest(kind: CatalogImageKind, params: URLSearchParams): CatalogImageRequest | null {
  const rawWidth = params.get("w");
  const revision = params.get("rev") ?? undefined;
  if (revision !== undefined && !REVISION.test(revision)) return null;
  const width = rawWidth === null ? undefined : Number(rawWidth);
  if (width !== undefined && (!/^[0-9]+$/.test(rawWidth!) || !(CATALOG_WIDTHS[kind] as readonly number[]).includes(width))) return null;
  return { width, revision };
}

/** Enable long-lived browser caching only after the server verifies the public revision. */
export function catalogCacheControl(request: CatalogImageRequest) {
  return request.revision ? PUBLIC_IMAGE_CACHE : LEGACY_IMAGE_CACHE;
}

function imageUrl(kind: CatalogImageKind, id: string, revision: string | null | undefined, width: number): string {
  const base = `/api/v1/${kind === "shop" ? "shops" : "products"}/${encodeURIComponent(id)}/image?w=${width}`;
  return revision && REVISION.test(revision) ? `${base}&rev=${revision}` : base;
}

export function catalogPicture(kind: CatalogImageKind, id: string, revision: string | null | undefined, widths: readonly number[], sizes: string) {
  return {
    src: imageUrl(kind, id, revision, widths[0]!),
    srcSet: widths.map(w => `${imageUrl(kind, id, revision, w)} ${w}w`).join(", "),
    sizes,
  };
}
