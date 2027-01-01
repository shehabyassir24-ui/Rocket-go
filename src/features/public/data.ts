import "server-only";
import { listBusinessTypes } from "@/server/catalog/categories";
import { listUsableCategories } from "@/server/catalog/products";
import type { SocialLinks } from "@/lib/catalog/shop-contact";
import { getPublicMenu, getPublicShopContact, listPublicMerchants } from "@/server/catalog/public";
import { listPublicOfferHighlights, listPublicOffers } from "@/server/offers/service";
import { getRatingSummaries, listPublicReviews } from "@/server/reviews/service";
import { failed, ready, type Loaded } from "@/features/shared/loaded";
import type { BusinessTypeOption, CategoryOption, MenuProduct, ShopReviewsView, ShopSummary } from "./types";

/**
 * Read-only adapters over the EXISTING public catalog services. Nothing here writes data or invents an endpoint.
 */

export async function loadBusinessTypes(): Promise<BusinessTypeOption[]> {
  const rows = await listBusinessTypes(true);
  return rows.map((r) => ({ code: r.code, nameAr: r.nameAr }));
}

export async function loadShops(filter: { q?: string; businessType?: string; ids?: string[] } = {}, ratingLimit = 100): Promise<ShopSummary[]> {
  const shops = await listPublicMerchants(filter);
  const ratings = await getRatingSummaries(shops.slice(0, ratingLimit).map((s) => s.id));
  return shops.map((s) => ({ ...s, rating: ratings.get(s.id) ?? null }));
}

export async function loadCategories(): Promise<CategoryOption[]> {
  return listUsableCategories();
}

export interface ShopPage {
  shop: ShopSummary;
  products: MenuProduct[];
  hasMore: boolean;
  contact: { phones: string[]; social: SocialLinks };
  reviews: ShopReviewsView;
}

/**
 * Shop details + menu. `getPublicMenu` returns only name/description, so address, type and open/closed come
 * from `listPublicMerchants` (matched by id). Backend wish: a `getPublicMerchant(id)` that returns them directly.
 */
export async function loadShopPage(merchantId: string, filter: { q?: string; categoryId?: string; productId?: string; page?: number } = {}): Promise<ShopPage | null> {
  const menu = await getPublicMenu(merchantId, filter);
  if (!menu) return null;
  // Read only this shop, not an arbitrary page of similarly named shops.
  // Contact and visible reviews can load in parallel once the menu passed the public-visibility gate.
  const [candidates, contactResult, raw] = await Promise.all([
    listPublicMerchants({ ids: [merchantId] }),
    getPublicShopContact(merchantId),
    listPublicReviews(merchantId),
  ]);
  const summary = candidates[0];
  const shop: ShopSummary = summary ? { ...summary, rating: raw.summary.count ? { average: raw.summary.average, count: raw.summary.count } : null } : {
    id: menu.merchant.id,
    name: menu.merchant.name,
    description: menu.merchant.description,
    businessType: "",
    address: null,
    hasImage: false,
    isOpen: false,
    orderAvailable: false,
  };
  const contact = contactResult ?? { phones: [], social: {} };
  const reviews: ShopReviewsView = { summary: raw.summary, reviews: raw.reviews.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) };
  return { shop, products: menu.products.map(p => ({ ...p, isAvailable: p.isAvailable && shop.isOpen && shop.orderAvailable !== false })), hasMore: menu.hasMore, contact, reviews };
}

export interface PublicOfferView {
  id: string;
  title: string;
  description: string | null;
  endsAt: string;
  shop: { id: string; name: string };
  /** Human label such as "خصم 20%" — null when the offer is informational only (discounts off or none set). */
  discountLabel: string | null;
  products: { id: string; name: string; priceCents: number; finalPriceCents: number }[];
}

/** Running offers from the real offers service. Discounted products appear only while the admin has discounts enabled. */
export async function loadOffers(): Promise<Loaded<PublicOfferView[]>> {
  try {
    const rows = await listPublicOffers();
    return ready(
      rows.map((o) => ({
        id: o.id,
        title: o.title,
        description: o.description,
        endsAt: o.endsAt.toISOString(),
        shop: o.shop,
        discountLabel: o.discount ? (o.discount.type === "PERCENT" ? `خصم ${o.discount.value / 100}%` : `خصم ${o.discount.value / 100} جنيه للوحدة`) : null,
        products: o.products,
      })),
    );
  } catch {
    return failed("تعذر تحميل العروض. حاول مرة أخرى.");
  }
}

/** Homepage needs only four offer cards, never product bodies or a full 100-offer listing. */
export async function loadHomeOffers(): Promise<PublicOfferView[]> {
  const rows = await listPublicOfferHighlights();
  return rows.map(o => ({
    id:o.id, title:o.title, description:o.description, endsAt:o.endsAt.toISOString(), shop:o.merchant,
    discountLabel:o.discount ? (o.discount.type === "PERCENT" ? `خصم ${o.discount.value / 100}%` : `خصم ${o.discount.value / 100} جنيه للوحدة`) : null,
    products:[],
  }));
}
