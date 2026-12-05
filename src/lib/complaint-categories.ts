// Problem types a customer picks when something went wrong with an order. These are the most common complaints about
// delivery apps (missing or wrong items, late or cold food, "delivered" orders that never arrived, driver conduct),
// so the customer reports in one tap instead of writing an essay, and the admin sees at a glance what happened.

export const COMPLAINT_CATEGORIES = [
  { code: "MISSING_ITEM", label: "صنف ناقص", urgent: true },
  { code: "WRONG_ITEM", label: "صنف غلط", urgent: false },
  { code: "NOT_DELIVERED", label: "الطلب موصلنيش", urgent: true },
  { code: "LATE", label: "اتأخر جداً", urgent: false },
  { code: "COLD_FOOD", label: "الأكل وصل بارد / حالته وحشة", urgent: false },
  { code: "DRIVER_BEHAVIOR", label: "تعامل السائق", urgent: false },
  { code: "OTHER", label: "حاجة تانية", urgent: false },
] as const;

export type ComplaintCategoryCode = (typeof COMPLAINT_CATEGORIES)[number]["code"];

export const COMPLAINT_CATEGORY_CODES = COMPLAINT_CATEGORIES.map((c) => c.code) as unknown as readonly [ComplaintCategoryCode, ...ComplaintCategoryCode[]];

export function isComplaintCategory(v: unknown): v is ComplaintCategoryCode {
  return typeof v === "string" && COMPLAINT_CATEGORIES.some((c) => c.code === v);
}

export function complaintCategoryLabel(code: string | null | undefined): string {
  return COMPLAINT_CATEGORIES.find((c) => c.code === code)?.label ?? "حاجة تانية";
}

export function isUrgentComplaint(code: string | null | undefined): boolean {
  return COMPLAINT_CATEGORIES.some((c) => c.code === code && c.urgent);
}

/** The reply-time promise shown to the customer when they file. */
export const COMPLAINT_REPLY_HOURS = 24;
