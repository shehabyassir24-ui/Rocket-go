"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/server/auth/guards";
import { setReviewHidden } from "@/server/reviews/service";

/** Hide or restore one review (complaints.manage). The service checks the permission again and writes the audit entry. */
export async function toggleReviewAction(formData: FormData): Promise<void> {
  const { user } = await requirePermission("complaints.manage");
  const id = formData.get("reviewId");
  const hide = formData.get("hide") === "1";
  if (typeof id !== "string" || !id) return;
  await setReviewHidden(user, id, hide);
  revalidatePath("/admin/reviews");
  revalidatePath("/shops", "layout");
}
