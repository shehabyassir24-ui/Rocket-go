/** Public storefront shapes. They match what `src/server/catalog/public.ts` returns today. */
export interface ShopSummary {
  id: string;
  name: string;
  description: string | null;
  businessType: string;
  phoneRepairEnabled?: boolean;
  address: string | null;
  hasImage: boolean;
  imageRevision?: string | null;
  isOpen: boolean;
  /** Open and eligible to receive sales orders; private balance is never exposed. */
  orderAvailable?: boolean;
  /** The shop pressed "busy": it is not taking orders for a while. */
  busy?: boolean;
  /** Usual preparation time in minutes, set by the shop. */
  prepMinutes?: number | null;
  /** Average of visible customer reviews; null while the shop has none. */
  rating?: { average: number; count: number } | null;
  /** Premium subscription: listed first with a badge. */
  featured?: boolean;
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
  hasVideo?: boolean;
  videoRevision?: string | null;
  hasImage: boolean;
  imageRevision?: string | null;
}

export interface BusinessTypeOption {
  code: string;
  nameAr: string;
}

export interface CategoryOption {
  id: string;
  label: string;
}
