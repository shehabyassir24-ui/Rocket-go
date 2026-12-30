export const periods = [3, 7, 15, 30];
export const durations = [1, 2, ...periods];

export function amount(c: { daily: number; packages: number[]; priorityDaily: number }, days: number, priority = false) {
  const i = periods.indexOf(days);
  const base = i < 0 ? days * c.daily : c.packages[i]!;
  return base + (priority ? days * c.priorityDaily : 0);
}

// Equal rotation for priority bookings, independent of what each advertiser paid.
export function rankedAds<T extends { priority: boolean }>(ads: T[], now = Date.now()) {
  const top = ads.filter((a) => a.priority);
  if (!top.length) return ads;
  const index = Math.floor(now / 60000) % top.length;
  return [...top.slice(index), ...top.slice(0, index), ...ads.filter((a) => !a.priority)];
}
