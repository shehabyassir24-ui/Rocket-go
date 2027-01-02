// A checkout has one address. Tie-break by merchant ID regardless of cart order.
export const EXTRA_SHOP_CENTS = 200;
export function tripFee(shops: readonly { merchantId: string; subtotalCents: number }[], base: number) {
  const primary = [...shops].sort((a,b) => b.subtotalCents - a.subtotalCents ||
    (a.merchantId < b.merchantId ? -1 : a.merchantId > b.merchantId ? 1 : 0))[0];
  const extra = Math.min(base, EXTRA_SHOP_CENTS);
  return {
    primary: primary?.merchantId,
    extra,
    total: primary ? base + (shops.length - 1) * extra : 0,
    forShop: (id: string) => id === primary?.merchantId ? base : extra,
  };
}
