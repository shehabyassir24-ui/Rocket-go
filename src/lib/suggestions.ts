// Suggestion kinds and statuses with their Arabic labels. Pure (safe in client components).
import type { IconName } from "@/components/ui/icon-paths";

export const SUGGESTION_KINDS = ["ADD_SHOP", "FEATURE", "IMPROVEMENT", "OTHER"] as const;
export type SuggestionKindCode = (typeof SUGGESTION_KINDS)[number];

export const SUGGESTION_STATUSES = ["NEW", "REVIEWING", "PLANNED", "DONE", "DECLINED"] as const;
export type SuggestionStatusCode = (typeof SUGGESTION_STATUSES)[number];

export const SUGGESTION_KIND_INFO: Record<SuggestionKindCode, { label: string; hint: string; icon: IconName }> = {
  ADD_SHOP: { label: "ضيفوا محل", hint: "محل بتحبه ونفسك تطلب منه على Rocket", icon: "store" },
  FEATURE: { label: "ميزة جديدة", hint: "حاجة مش موجودة ونفسك تلاقيها", icon: "plusSquare" },
  IMPROVEMENT: { label: "تسهيل أو تحسين", hint: "حاجة موجودة ممكن تبقى أسهل أو أسرع", icon: "zap" },
  OTHER: { label: "حاجة تانية", hint: "أي فكرة أو رأي", icon: "messageCircle" },
};

export const SUGGESTION_STATUS_LABELS: Record<SuggestionStatusCode, string> = {
  NEW: "وصلنا",
  REVIEWING: "بندرسه",
  PLANNED: "هيتنفذ قريب",
  DONE: "اتنفذ",
  DECLINED: "مش هينفع دلوقتي",
};

export const SUGGESTION_STATUS_TONES: Record<SuggestionStatusCode, "neutral" | "info" | "warning" | "success" | "danger"> = {
  NEW: "neutral",
  REVIEWING: "info",
  PLANNED: "warning",
  DONE: "success",
  DECLINED: "danger",
};

/** The path a suggestion travels, for the progress line shown to its author. */
export const SUGGESTION_STEPS: SuggestionStatusCode[] = ["NEW", "REVIEWING", "PLANNED", "DONE"];
