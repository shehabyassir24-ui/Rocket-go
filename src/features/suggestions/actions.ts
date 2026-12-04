"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { requirePermission, requireRole } from "@/server/auth/guards";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { handleSuggestion, submitSuggestion, toggleSuggestionVote } from "@/server/suggestions/service";
import { DENIED_ERROR, GENERIC_ERROR } from "@/features/shared/messages";

const text = (formData: FormData, name: string) => {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
};

const FIELD_ERRORS: Record<string, string> = {
  kind: "اختار نوع الاقتراح.",
  title: "اكتب عنوان قصير (من 3 لـ 100 حرف).",
  details: "اشرح اقتراحك في سطرين على الأقل (10 حروف أو أكتر).",
  shopName: "اكتب اسم المحل.",
  shopArea: "اسم المنطقة طويل.",
  shopPhone: "رقم المحل مش صحيح. اكتب رقم موبايل مصري أو سيبه فاضي.",
};

function paths(role: string) {
  return role === "MERCHANT" ? "/merchant/suggestions" : "/account/suggestions";
}

export async function submitSuggestionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireRole("CUSTOMER", "MERCHANT");
  try {
    const r = await submitSuggestion(user, {
      kind: text(formData, "kind"),
      title: text(formData, "title"),
      details: text(formData, "details"),
      shopName: text(formData, "shopName"),
      shopArea: text(formData, "shopArea"),
      shopPhone: text(formData, "shopPhone"),
    });
    if (!r.ok) {
      if (r.error === "RATE_LIMITED") return { error: "بعت اقتراحات كتير النهارده. شكراً ليك! جرّب تاني بكره." };
      return { fieldErrors: r.field ? { [r.field]: FIELD_ERRORS[r.field] ?? GENERIC_ERROR } : {}, error: "راجع البيانات اللي تحت." };
    }
    revalidatePath(paths(user.role));
    return { message: "وصلنا اقتراحك، شكراً ليك! 🙏 هتلاقيه في «اقتراحاتي» وهنبلغك أول ما نرد عليه." };
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: DENIED_ERROR };
    console.error(error);
    return { error: GENERIC_ERROR };
  }
}

export async function voteSuggestionAction(formData: FormData): Promise<void> {
  const { user } = await requireRole("CUSTOMER", "MERCHANT");
  try {
    await toggleSuggestionVote(user, text(formData, "suggestionId").slice(0, 64));
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
  }
  revalidatePath(paths(user.role));
}

export async function handleSuggestionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requirePermission("complaints.manage");
  try {
    const r = await handleSuggestion(user, text(formData, "suggestionId").slice(0, 64), { status: text(formData, "status"), reply: text(formData, "reply"), isPublic: text(formData, "isPublic") === "on" });
    if (!r.ok) return { error: r.field === "reply" ? "لو هترفض الاقتراح اكتب السبب لصاحبه (5 حروف على الأقل)." : "البيانات مش صحيحة." };
    revalidatePath("/admin/suggestions");
    return { message: "اتحفظ، وصاحب الاقتراح وصله إشعار." };
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: DENIED_ERROR };
    if (error instanceof NotFoundError) return { error: "الاقتراح مش موجود." };
    console.error(error);
    return { error: GENERIC_ERROR };
  }
}
