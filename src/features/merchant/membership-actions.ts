"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { requireRole } from "@/server/auth/guards";
import { AuthorizationError } from "@/server/errors";
import { requestMembershipPurchase } from "@/server/memberships/service";
import { uploadPlanReceipt } from "@/server/orders/receipts";
import { DENIED_ERROR, GENERIC_ERROR, MEMBERSHIP_MESSAGES, UPLOAD_MESSAGES } from "@/features/shared/messages";

/** The shop owner sends the subscription transfer proof. Nothing changes until an admin approves the payment. */
export async function membershipPurchaseAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireRole("MERCHANT");
  const get = (name: string) => {
    const v = formData.get(name);
    return typeof v === "string" ? v.trim() : "";
  };
  const file = formData.get("receipt");
  if (!(file instanceof File) || file.size === 0) return { fieldErrors: { receipt: "اختر صورة الإيصال." } };
  try {
    const upload = await uploadPlanReceipt(user, new Uint8Array(await file.arrayBuffer()));
    if (!upload.ok) return { error: UPLOAD_MESSAGES[upload.error] ?? GENERIC_ERROR };
    const result = await requestMembershipPurchase(user, { planCode: get("packageId"), method: get("method"), referenceNo: get("referenceNo"), uploadId: upload.uploadId });
    if (!result.ok) return { error: MEMBERSHIP_MESSAGES[result.error] ?? GENERIC_ERROR };
    revalidatePath("/merchant", "layout");
    return { message: "اتبعت طلب الاشتراك. هيتفعّل أول ما الإدارة تأكد التحويل، والمدة الباقية من اشتراكك الحالي بتتضاف." };
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: DENIED_ERROR };
    console.error(error);
    return { error: GENERIC_ERROR };
  }
}
