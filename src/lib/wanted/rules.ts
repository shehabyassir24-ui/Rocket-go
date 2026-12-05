// «مطلوب» rules shared by the server and the pages (pure, unit-tested).

export const WANTED_DAYS = 30; // a request stays on the Wanted list this long unless fulfilled or closed
export const UNANSWERED_HOURS = 24; // after this with no offer it is shown as «محدش لقاها لسه»
export const TITLE_MIN = 3;
export const TITLE_MAX = 80;
export const DESCRIPTION_MAX = 500;
export const NOTE_MAX = 300;
export const MAX_QUANTITY = 100;
export const MAX_PRICE_CENTS = 50_000_000; // 500,000 EGP
export const MAX_FEE_CENTS = 100_000; // 1,000 EGP
export const MAX_PREP_MINUTES = 14 * 24 * 60; // two weeks (a part that has to be ordered)

/** Phone numbers and links would take the deal off the platform (and expose the customer); they are refused. */
export function hasContactInfo(text: string): boolean {
  const digits = text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[\s\-.()+]/g, "");
  if (/\d{8,}/.test(digits)) return true;
  return /(https?:\/\/|www\.|\.com\b|\.net\b|wa\.me|t\.me|facebook\.com|fb\.me)/i.test(text);
}

/** Collapses spaces and strips control characters. */
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max + 1);
}

export interface ComparableOffer { id: string; priceCents: number; deliveryFeeCents: number; prepMinutes: number }
export type OfferBadge = "cheapest" | "fastest";

/** Offers by what the customer pays (price + delivery), with «الأرخص» and «الأسرع» badges when there is a choice. */
export function rankOffers<T extends ComparableOffer>(offers: T[]): (T & { totalCents: number; badges: OfferBadge[] })[] {
  const ranked = offers.map((o) => ({ ...o, totalCents: o.priceCents + o.deliveryFeeCents, badges: [] as OfferBadge[] })).sort((a, b) => a.totalCents - b.totalCents || a.prepMinutes - b.prepMinutes);
  if (ranked.length > 1) {
    const cheapest = ranked[0]!.totalCents;
    const fastest = Math.min(...ranked.map((o) => o.prepMinutes));
    for (const o of ranked) {
      if (o.totalCents === cheapest) o.badges.push("cheapest");
      if (o.prepMinutes === fastest) o.badges.push("fastest");
    }
  }
  return ranked;
}

export function isUnanswered(r: { createdAt: Date; offerCount: number }, now = new Date()): boolean {
  return r.offerCount === 0 && now.getTime() - r.createdAt.getTime() >= UNANSWERED_HOURS * 3_600_000;
}

/** "خلال ٤٥ دقيقة" / "خلال ٣ ساعات" / "خلال يومين" for the prep time an offer promises. */
export function prepLabel(minutes: number): string {
  if (minutes < 60) return `خلال ${minutes} دقيقة`;
  if (minutes < 24 * 60) {
    const h = Math.round(minutes / 60);
    return h === 1 ? "خلال ساعة" : h === 2 ? "خلال ساعتين" : `خلال ${h} ساعات`;
  }
  const d = Math.round(minutes / (24 * 60));
  return d === 1 ? "خلال يوم" : d === 2 ? "خلال يومين" : `خلال ${d} أيام`;
}
