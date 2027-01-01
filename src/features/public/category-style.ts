import type { IconName } from "@/components/ui/icon";

/** Icon per business kind (by code); every kind shares ONE tint so the site keeps a single colour language. Unknown kinds fall back to a neutral store tile. */
const ICONS: Record<string, IconName> = {
  restaurant: "utensils",
  supermarket: "cart",
  phones: "smartphone",
  phone_repair: "smartphone",
  pharmacy: "pill",
  bakery: "cake",
  greengrocer: "apple",
  clothes: "shirt",
  electronics: "monitor",
  home: "home",
  bird: "feather",
  fish: "fish",
  herbalist: "leaf",
  cosmetics: "droplet",
  eyewear: "glasses",
  stationery: "book",
};
const TINT = "bg-brand-soft text-accent-deep";

export function categoryStyle(code: string): { icon: IconName; tint: string } {
  return { icon: ICONS[code] ?? "store", tint: TINT };
}
