"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePermission } from "@/server/auth/guards";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { reviewMerchant } from "@/server/merchants/service";
import { setMembershipByAdmin } from "@/server/memberships/service";

const reviewSchema = z.object({
  merchantId: z.string().min(1).max(64),
  action: z.enum(["APPROVE", "REJECT", "SUSPEND", "REACTIVATE"]),
  reason: z.string().trim().max(300).optional(),
});

const membershipSchema = z.object({
  merchantId: z.string().min(1).max(64),
  planCode: z.string().min(1).max(40),
  days: z.coerce.number().int().min(0).max(3660),
});

function back(notice: string): never {
  revalidatePath("/admin/merchants");
  redirect(`/admin/merchants?notice=${notice}`);
}

export async function reviewMerchantAction(formData: FormData): Promise<void> {
  const { user } = await requirePermission("merchants.review");
  const parsed = reviewSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) back("invalid");
  try {
    const result = await reviewMerchant(user, parsed.data.merchantId, parsed.data.action, parsed.data.reason);
    if (!result.ok) back(result.error === "REASON_REQUIRED" ? "reason" : "transition");
  } catch (error) {
    if (error instanceof AuthorizationError) back("forbidden");
    if (error instanceof NotFoundError) back("missing");
    throw error;
  }
  back("done");
}

/** The admin sets the shop's subscription (plan and length). 0 days ends it now and hides the shop. */
export async function setMembershipAction(formData: FormData): Promise<void> {
  const { user } = await requirePermission("merchants.review");
  const parsed = membershipSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) back("invalid");
  try {
    const r = await setMembershipByAdmin(user, parsed.data.merchantId, parsed.data.planCode, parsed.data.days);
    if (!r.ok) back("invalid");
  } catch (error) {
    if (error instanceof AuthorizationError) back("forbidden");
    if (error instanceof NotFoundError) back("missing");
    throw error;
  }
  back("done");
}
