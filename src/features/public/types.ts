/** Public storefront shapes. They match what `src/server/catalog/public.ts` returns today. */
export interface ShopSummary {
  id: string;
  name: string;
  description: string | null;
  businessType: string;
  address: string | null;
  hasImage: boolean;
  isOpen: boolean;
  /** Average of visible customer reviews; null while the shop has none. */
  rating?: { average: number; count: number } | null;
}

export interface ShopReviewView {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  author: string;
}

export interface ShopReviewsView {
  summary: { average: number; count: number; breakdown: { stars: number; count: number }[] };
  reviews: ShopReviewView[];
}

export interface MenuProduct {
  id: string;
  nameAr: string;
  description: string | null;
  priceCents: number;
  isAvailable: boolean;
  categoryId: string;
  hasImage: boolean;
}

export interface BusinessTypeOption {
  code: string;
  nameAr: string;
}

export interface CategoryOption {
  id: string;
  label: string;
}
