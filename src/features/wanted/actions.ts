"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { requireRole } from "@/server/auth/guards";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import {
  acceptWantedOffer,
  closeWanted,
  createWantedRequest,
  createDirectRequest,
  hideWantedByAdmin,
  reopenWanted,
  submitWantedOffer,
  withdrawWantedOffer,
  type WantedResult,
} from "@/server/wanted/service";
import { DENIED_ERROR, GENERIC_ERROR, NOT_FOUND_ERROR } from "@/features/shared/messages";
import { FIELD_MESSAGES, WANTED_MESSAGES } from "./messages";

const text = (formData: FormData, name: string) => {
  const v = formData.get(name);
  return typeof v === "string" ? v.trim() : "";
};

function toState(result: WantedResult, success: string): FormState {
  if (result.ok) return { message: success };
  if (result.field) return { fieldErrors: { [result.field]: FIELD_MESSAGES[result.field] ?? WANTED_MESSAGES.INVALID_REQUEST } };
  return { error: WANTED_MESSAGES[result.error] ?? GENERIC_ERROR };
}
function thrown(error: unknown): FormState {
  if (error instanceof AuthorizationError) return { error: DENIED_ERROR };
  if (error instanceof NotFoundError) return { error: NOT_FOUND_ERROR };
  console.error(error);
  return { error: GENERIC_ERROR };
}
function refresh() {
  revalidatePath("/account/wanted", "layout");
  revalidatePath("/merchant/wanted", "layout");
  revalidatePath("/wanted");
}

// ───────────── customer ─────────────

export async function createDirectAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireRole("CUSTOMER");
  let id: string;
  try {
    const result = await createDirectRequest(user, text(formData, "shopId"), text(formData, "body"), text(formData, "key"));
    if (!result.ok) return toState(result, "");
    id = result.id;
  } catch (error) {
    return thrown(error);
  }
  refresh();
  redirect(`/account/wanted/${id}?new=1`);
}

export type CreateState = FormState & { id?: string };

/** Creates the request; the page then uploads the optional photo to the image endpoint (server actions cap at 1 MB). */
export async function createWantedAction(_prev: CreateState, formData: FormData): Promise<CreateState> {
  const { user } = await requireRole("CUSTOMER");
  try {
    const result = await createWantedRequest(user, {
      title: text(formData, "title"),
      description: text(formData, "description"),
      quantity: text(formData, "quantity"),
      businessType: text(formData, "businessType"),
      addressId: text(formData, "addressId"),
    });
    if (!result.ok) return toState(result, "");
    refresh();
    return { message: "اتنشر طلبك.", id: result.id };
  } catch (error) {
    return thrown(error);
  }
}

export type AcceptState = FormState & { parentOrderId?: string };

/** On success the customer goes straight to the new order to pay it (a redirect: the offer card is gone after this). */
export async function acceptOfferAction(_prev: AcceptState, formData: FormData): Promise<AcceptState> {
  const { user } = await requireRole("CUSTOMER");
  let parentOrderId: string;
  try {
    const result = await acceptWantedOffer(user, { offerId: text(formData, "offerId"), version: text(formData, "version"), addressId: text(formData, "addressId") });
    if (!result.ok) return toState(result, "");
    parentOrderId = result.parentOrderId;
  } catch (error) {
    return thrown(error);
  }
  refresh();
  revalidatePath("/account/orders");
  redirect(`/account/orders/${parentOrderId}`);
}

export async function closeWantedAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireRole("CUSTOMER");
  try {
    const result = await closeWanted(user, text(formData, "requestId"));
    refresh();
    return toState(result, "اتقفل الطلب.");
  } catch (error) {
    return thrown(error);
  }
}

export async function reopenWantedAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireRole("CUSTOMER");
  try {
    const result = await reopenWanted(user, text(formData, "requestId"));
    refresh();
    return toState(result, "رجع طلبك لقائمة المطلوب لمدة 30 يوم.");
  } catch (error) {
    return thrown(error);
  }
}

// ───────────── shop ─────────────

export async function submitOfferAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireRole("MERCHANT");
  try {
    const result = await submitWantedOffer(user, text(formData, "requestId"), {
      priceEgp: text(formData, "priceEgp"),
      deliveryFeeEgp: text(formData, "deliveryFeeEgp"),
      prepMinutes: text(formData, "prepMinutes"),
      note: text(formData, "note"),
    });
    refresh();
    if (result.ok) return { message: result.updated ? "اتعدّل عرضك ووصل للعميل." : "وصل عرضك للعميل. هنبلغك أول ما يختار." };
    return toState(result, "");
  } catch (error) {
    return thrown(error);
  }
}

export async function withdrawOfferAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireRole("MERCHANT");
  try {
    const result = await withdrawWantedOffer(user, text(formData, "requestId"));
    refresh();
    return toState(result, "سحبت عرضك.");
  } catch (error) {
    return thrown(error);
  }
}

// ───────────── admin ─────────────

export async function hideWantedAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireRole("ADMIN");
  try {
    const result = await hideWantedByAdmin(user, text(formData, "requestId"));
    refresh();
    revalidatePath("/admin/wanted");
    return toState(result, "اتخفى الطلب.");
  } catch (error) {
    return thrown(error);
  }
}
