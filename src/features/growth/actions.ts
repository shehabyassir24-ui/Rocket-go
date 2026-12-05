"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/server/auth/session";
import { NotFoundError } from "@/server/errors";
import { toggleFavoriteShop } from "@/server/favorites/service";

/** Heart button on a shop page. A visitor who is not signed in is sent to log in and comes back to the shop. */
export async function toggleFavoriteAction(formData: FormData): Promise<void> {
  const merchantId = String(formData.get("merchantId") ?? "").slice(0, 64);
  const session = await getCurrentSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/shops/${merchantId}`)}`);
  if (session.user.role !== "CUSTOMER") return;
  try {
    await toggleFavoriteShop(session.user, merchantId);
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
  }
  revalidatePath(`/shops/${merchantId}`);
  revalidatePath("/account/favorites");
}
