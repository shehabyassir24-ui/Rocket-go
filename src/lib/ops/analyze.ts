// "مركز العمليات": operations research for a shop, from its own orders (pure, no framework imports, unit-tested).
//
// - Demand: when orders come (Cairo weekday x hour), the busiest windows, and tomorrow's forecast
//   (average of the same weekday over the window, i.e. a seasonal moving average).
// - Capacity (queueing, Little's law L = λ·W): orders in the kitchen at once = arrival rate per hour × prep time,
//   so the number of people preparing and drivers each hour needs.
// - Service level: time to accept, prep time (median and 80th percentile), delivery time, on-time share.
// - Menu engineering (ABC / Pareto): the few products that make most of the revenue, slow movers, and products
//   bought together (co-occurrence), which make good bundle offers.
// - Recommendations: ranked, plain-language actions built from the numbers above.

export interface OpsOrder {
  id: string;
  createdAt: Date;
  /** When the order reached the shop for a decision (payment confirmed); accept time counts from here. */
  awaitingAt: Date | null;
  approvedAt: Date | null;
  readyAt: Date | null;
  deliveredAt: Date | null;
  cancelled: boolean;
  /** Rejected by the shop, or cancelled before it accepted. */
  declined: boolean;
  subtotalCents: number;
  /** The latest arrival the customer could expect at acceptance, minutes after it (see lib/eta promisedMinutes). */
  promisedMinutes: number | null;
  items: { productId: string | null; name: string; quantity: number; lineTotalCents: number }[];
}

export interface OpsProduct {
  id: string;
  name: string;
  priceCents: number;
  isAvailable: boolean;
}

export interface OpsInput {
  orders: OpsOrder[];
  products: OpsProduct[];
  /** The prep time the shop set (minutes); null = platform default. */
  prepMinutes: number | null;
  ratings: number[];
  days: number;
  now: Date;
}

export type Priority = "high" | "medium" | "low";
export interface Recommendation {
  id: string;
  priority: Priority;
  title: string;
  detail: string;
  href?: string;
}

export interface HourPlan {
  hour: number;
  ordersPerHour: number;
  inKitchen: number;
  preparers: number;
  drivers: number;
}

export interface OpsReport {
  days: number;
  kpis: {
    orders: number;
    delivered: number;
    cancelled: number;
    declined: number;
    revenueCents: number;
    avgBasketCents: number;
    acceptanceRate: number | null;
    cancelRate: number | null;
    acceptMinutesMedian: number | null;
    prepMinutesMedian: number | null;
    prepMinutesP80: number | null;
    deliveryMinutesMedian: number | null;
    onTimeRate: number | null;
    rating: number | null;
    ratingCount: number;
  };
  /** [weekday 0=Sat..6=Fri][hour 0..23] order counts, Cairo time. */
  heatmap: number[][];
  peaks: { weekday: number; hour: number; orders: number }[];
  forecast: { weekday: number; orders: number; busyHours: number[] };
  staffing: HourPlan[];
  products: {
    abc: { id: string | null; name: string; revenueCents: number; quantity: number; share: number; cls: "A" | "B" | "C" }[];
    slow: { id: string; name: string }[];
    pairs: { a: string; b: string; together: number }[];
  };
  suggestedPrepMinutes: number | null;
  recommendations: Recommendation[];
}

export const WEEKDAYS = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"] as const;
const DEFAULT_PREP = 20;
/** Orders one person can prepare side by side. */
const ORDERS_PER_PREPARER = 3;
/** A driver's round trip for one order, minutes (shop -> customer -> back). */
const DRIVER_ROUND_TRIP = 35;

const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Cairo", weekday: "short", hour: "2-digit", hourCycle: "h23" });
const DAY_INDEX: Record<string, number> = { Sat: 0, Sun: 1, Mon: 2, Tue: 3, Wed: 4, Thu: 5, Fri: 6 };

/** Cairo weekday (0 = Saturday) and hour of an instant. */
export function cairoSlot(at: Date): { weekday: number; hour: number } {
  const parts = fmt.formatToParts(at);
  const wd = parts.find((p) => p.type === "weekday")?.value ?? "Sat";
  const hr = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  return { weekday: DAY_INDEX[wd] ?? 0, hour: hr % 24 };
}

export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1));
  return s[idx]!;
}

const minutes = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 60_000;
const round1 = (n: number) => Math.round(n * 10) / 10;
const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

export function hourLabel(h: number): string {
  const suffix = h < 12 ? "ص" : "م";
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve} ${suffix}`;
}

export function analyzeOperations(input: OpsInput): OpsReport {
  const { orders, products } = input;
  const days = Math.max(1, input.days);
  const real = orders.filter((o) => !o.declined);
  const delivered = orders.filter((o) => o.deliveredAt);
  const cancelled = orders.filter((o) => o.cancelled && !o.declined);
  const revenueCents = delivered.reduce((n, o) => n + o.subtotalCents, 0);

  const acceptTimes = orders.filter((o) => o.approvedAt).map((o) => minutes(o.awaitingAt ?? o.createdAt, o.approvedAt!)).filter((m) => m >= 0 && m < 1440);
  const prepTimes = orders.filter((o) => o.approvedAt && o.readyAt).map((o) => minutes(o.approvedAt!, o.readyAt!)).filter((m) => m >= 0 && m < 240);
  const deliveryTimes = delivered.filter((o) => o.approvedAt).map((o) => minutes(o.approvedAt!, o.deliveredAt!)).filter((m) => m >= 0 && m < 600);
  const withPromise = delivered.filter((o) => o.approvedAt && o.promisedMinutes !== null);
  const onTime = withPromise.filter((o) => minutes(o.approvedAt!, o.deliveredAt!) <= o.promisedMinutes!).length;
  const decided = orders.filter((o) => o.approvedAt || o.declined).length;

  // Demand
  const heatmap = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const o of real) {
    const { weekday, hour } = cairoSlot(o.createdAt);
    heatmap[weekday]![hour]! += 1;
  }
  const cells: { weekday: number; hour: number; orders: number }[] = [];
  heatmap.forEach((row, weekday) => row.forEach((n, hour) => n > 0 && cells.push({ weekday, hour, orders: n })));
  const peaks = cells.sort((a, b) => b.orders - a.orders).slice(0, 3);

  // How many of each weekday the window holds (for per-day averages).
  const weekdayCount = Array<number>(7).fill(0);
  for (let i = 0; i < days; i++) weekdayCount[cairoSlot(new Date(input.now.getTime() - i * 86_400_000)).weekday]! += 1;
  const tomorrow = cairoSlot(new Date(input.now.getTime() + 86_400_000)).weekday;
  const tmRow = heatmap[tomorrow]!;
  const perTomorrow = Math.max(1, weekdayCount[tomorrow]!);
  const forecastOrders = round1(tmRow.reduce((a, b) => a + b, 0) / perTomorrow);
  const busyHours = tmRow.map((n, h) => ({ n, h })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3).map((x) => x.h).sort((a, b) => a - b);

  // Capacity per hour of day (averaged over all days in the window), Little's law.
  const prepW = percentile(prepTimes, 50) ?? input.prepMinutes ?? DEFAULT_PREP;
  const staffing: HourPlan[] = [];
  for (let hour = 0; hour < 24; hour++) {
    const total = heatmap.reduce((n, row) => n + row[hour]!, 0);
    if (total === 0) continue;
    const lambda = total / days; // orders per hour on an average day
    const peakLambda = Math.max(...heatmap.map((row, wd) => row[hour]! / Math.max(1, weekdayCount[wd]!))); // the busiest weekday at this hour
    const inKitchen = (peakLambda * prepW) / 60;
    staffing.push({
      hour,
      ordersPerHour: round1(lambda),
      inKitchen: round1(inKitchen),
      preparers: Math.max(1, Math.ceil(inKitchen / ORDERS_PER_PREPARER)),
      drivers: Math.max(1, Math.ceil((peakLambda * DRIVER_ROUND_TRIP) / 60)),
    });
  }

  // Menu engineering
  const byProduct = new Map<string, { id: string | null; name: string; revenueCents: number; quantity: number }>();
  for (const o of delivered) {
    for (const it of o.items) {
      const key = it.productId ?? `name:${it.name}`;
      const cur = byProduct.get(key) ?? { id: it.productId, name: it.name, revenueCents: 0, quantity: 0 };
      cur.revenueCents += it.lineTotalCents;
      cur.quantity += it.quantity;
      byProduct.set(key, cur);
    }
  }
  const ranked = [...byProduct.values()].sort((a, b) => b.revenueCents - a.revenueCents);
  const totalRev = ranked.reduce((n, p) => n + p.revenueCents, 0);
  let cum = 0;
  const abc = ranked.map((p) => {
    const before = cum;
    cum += p.revenueCents;
    const share = totalRev > 0 ? p.revenueCents / totalRev : 0;
    const cls: "A" | "B" | "C" = totalRev > 0 && before / totalRev < 0.8 ? "A" : totalRev > 0 && before / totalRev < 0.95 ? "B" : "C";
    return { ...p, share: round1(share * 100), cls };
  });
  const sold = new Set(ranked.map((p) => p.id).filter(Boolean));
  const slow = products.filter((p) => p.isAvailable && !sold.has(p.id)).map((p) => ({ id: p.id, name: p.name }));

  const pairCount = new Map<string, { a: string; b: string; together: number }>();
  for (const o of delivered) {
    const names = [...new Set(o.items.map((i) => i.name))].sort();
    for (let i = 0; i < names.length; i++)
      for (let j = i + 1; j < names.length; j++) {
        const k = `${names[i]}|${names[j]}`;
        const cur = pairCount.get(k) ?? { a: names[i]!, b: names[j]!, together: 0 };
        cur.together += 1;
        pairCount.set(k, cur);
      }
  }
  const pairs = [...pairCount.values()].filter((p) => p.together >= 2).sort((a, b) => b.together - a.together).slice(0, 5);

  // Prep time the shop should promise: what it actually achieves 80% of the time, rounded to 5.
  const p80 = percentile(prepTimes, 80);
  const set = input.prepMinutes ?? DEFAULT_PREP;
  const suggestedPrepMinutes = p80 !== null && prepTimes.length >= 5 && Math.abs(p80 - set) >= 5 ? Math.max(5, Math.round(p80 / 5) * 5) : null;

  const rating = input.ratings.length ? round1(input.ratings.reduce((a, b) => a + b, 0) / input.ratings.length) : null;
  const kpis: OpsReport["kpis"] = {
    orders: orders.length,
    delivered: delivered.length,
    cancelled: cancelled.length,
    declined: orders.filter((o) => o.declined).length,
    revenueCents,
    avgBasketCents: delivered.length ? Math.round(revenueCents / delivered.length) : 0,
    acceptanceRate: ratio(orders.filter((o) => o.approvedAt).length, decided),
    cancelRate: ratio(cancelled.length, real.length),
    acceptMinutesMedian: percentile(acceptTimes, 50) === null ? null : round1(percentile(acceptTimes, 50)!),
    prepMinutesMedian: percentile(prepTimes, 50) === null ? null : round1(percentile(prepTimes, 50)!),
    prepMinutesP80: p80 === null ? null : round1(p80),
    deliveryMinutesMedian: percentile(deliveryTimes, 50) === null ? null : round1(percentile(deliveryTimes, 50)!),
    onTimeRate: ratio(onTime, withPromise.length),
    rating,
    ratingCount: input.ratings.length,
  };

  const report: OpsReport = {
    days,
    kpis,
    heatmap,
    peaks,
    forecast: { weekday: tomorrow, orders: forecastOrders, busyHours },
    staffing,
    products: { abc, slow, pairs },
    suggestedPrepMinutes,
    recommendations: [],
  };
  report.recommendations = recommend(report, input);
  return report;
}

const pct = (r: number) => `${Math.round(r * 100)}%`;

function recommend(r: OpsReport, input: OpsInput): Recommendation[] {
  const out: Recommendation[] = [];
  const k = r.kpis;
  if (k.orders === 0) {
    out.push({ id: "first-orders", priority: "high", title: "لسه مفيش طلبات كفاية للتحليل", detail: "كمّل صفحة محلك، ضيف صور للمنتجات، واعمل عرض افتتاح. أول ما الطلبات تيجي هنا هيظهرلك تحليل كامل لأوقات الذروة والعمالة والمنتجات.", href: "/merchant/offers" });
    return out;
  }
  if (k.acceptMinutesMedian !== null && k.acceptMinutesMedian > 5)
    out.push({ id: "accept-fast", priority: "high", title: "بترد على الطلبات ببطء", detail: `وسيط وقت قبول الطلب ${k.acceptMinutesMedian} دقيقة. العملاء بيلغوا لما الرد يتأخر؛ خلي الهدف أقل من 3 دقايق وفعّل إشعارات الطلبات على الموبايل.`, href: "/merchant/orders" });
  if (k.acceptanceRate !== null && k.acceptanceRate < 0.9)
    out.push({ id: "acceptance", priority: "high", title: "نسبة رفض الطلبات عالية", detail: `بتقبل ${pct(k.acceptanceRate)} بس من الطلبات. لو السبب نفاد منتجات، اقفلها من «المنتجات» بدل ما ترفض الطلب، ولو زحمة استخدم زرار «مشغول».`, href: "/merchant/products" });
  if (r.suggestedPrepMinutes !== null) {
    const set = input.prepMinutes ?? DEFAULT_PREP;
    out.push(
      r.suggestedPrepMinutes > set
        ? { id: "prep-up", priority: "high", title: `ارفع وقت التجهيز لـ ${r.suggestedPrepMinutes} دقيقة`, detail: `انت كاتب ${set} دقيقة بس فعلياً 80% من الطلبات بتخلص في ${r.kpis.prepMinutesP80} دقيقة. الوعد الأدق بيقلل الطلبات المتأخرة وتعويضات التأخير والتقييمات الوحشة.`, href: "/merchant" }
        : { id: "prep-down", priority: "medium", title: `تقدر تنزّل وقت التجهيز لـ ${r.suggestedPrepMinutes} دقيقة`, detail: `انت أسرع من اللي كاتبه (${set} دقيقة). راجع تقدير التجهيز قبل تعديله عشان توازن بين الدقة والسرعة.`, href: "/merchant" },
    );
  }
  if (k.onTimeRate !== null && k.onTimeRate < 0.85)
    out.push({ id: "on-time", priority: "high", title: `${pct(1 - k.onTimeRate)} من الطلبات تجاوزت الوقت التقديري`, detail: "راجع جدول العمالة والسائقين تحت في ساعات الذروة، واسند الطلب للسائق أول ما تقبله مش لما يجهز." });
  const peakPlan = [...r.staffing].sort((a, b) => b.inKitchen - a.inKitchen)[0];
  if (peakPlan && (peakPlan.preparers > 1 || peakPlan.drivers > 1))
    out.push({ id: "staff-peak", priority: "medium", title: `جهّز ${peakPlan.preparers} في المطبخ و${peakPlan.drivers} سائق الساعة ${hourLabel(peakPlan.hour)}`, detail: `دي أزحم ساعة عندك (حوالي ${peakPlan.inKitchen} طلب بيتجهز في نفس الوقت في أزحم يوم). الحساب بقانون ليتل: الطلبات في الساعة × وقت التجهيز.`, href: "/merchant/drivers" });
  if (r.forecast.orders >= 1)
    out.push({ id: "forecast", priority: "low", title: `بكرة ${WEEKDAYS[r.forecast.weekday]} متوقع حوالي ${Math.round(r.forecast.orders)} طلب`, detail: r.forecast.busyHours.length ? `أكتر ساعات متوقع فيها طلبات: ${r.forecast.busyHours.map(hourLabel).join("، ")}. جهّز الخامات والعمالة قبلها.` : "جهّز الخامات على قد المتوقع." });
  const top = r.products.abc.filter((p) => p.cls === "A");
  if (top.length > 0 && r.products.abc.length >= 4)
    out.push({ id: "abc", priority: "medium", title: `${top.length} منتجات بتجيب ${Math.round(top.reduce((n, p) => n + p.share, 0))}% من مبيعاتك`, detail: `ركّز عليهم: ${top.slice(0, 3).map((p) => p.name).join("، ")}. خليهم دايماً متاحين، بصور حلوة، وفي أول المنيو.`, href: "/merchant/products" });
  const pair = r.products.pairs[0];
  if (pair)
    out.push({ id: "bundle", priority: "medium", title: `اعمل عرض «${pair.a} + ${pair.b}»`, detail: `العملاء طلبوهم مع بعض ${pair.together} مرات. عرض مجمّع بخصم بسيط بيرفع متوسط الفاتورة.`, href: "/merchant/offers" });
  if (r.products.slow.length > 0)
    out.push({ id: "slow", priority: "low", title: `${r.products.slow.length} منتجات متاحة ومحدش طلبها`, detail: `زي: ${r.products.slow.slice(0, 3).map((p) => p.name).join("، ")}. حسّن الصورة والوصف، أو اعمل عليهم عرض، أو اقفلهم لو مش هتكمل فيهم.`, href: "/merchant/products" });
  if (k.cancelRate !== null && k.cancelRate > 0.1)
    out.push({ id: "cancel", priority: "medium", title: `نسبة الإلغاء ${pct(k.cancelRate)}`, detail: "راجع أسباب الإلغاء ورسائل العملاء. التأخير في القبول أو التجهيز أسباب محتملة، مش نتيجة مؤكدة من الأرقام دي." });
  if (k.rating !== null && k.rating < 4 && k.ratingCount >= 3)
    out.push({ id: "rating", priority: "high", title: `تقييمك ${k.rating} من 5`, detail: "اقرا التعليقات في «تقييمات العملاء» وصلّح أكتر مشكلة متكررة. التقييم بيأثر على ترتيبك قدام العملاء.", href: "/merchant/reviews" });
  const order: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
  return out.sort((a, b) => order[a.priority] - order[b.priority]);
}
