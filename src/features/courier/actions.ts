"use server";
import { requireUser, requirePermission } from "@/server/auth/guards";
import { consumeRateLimit } from "@/lib/rate-limit";
import { revalidatePath } from "next/cache";
import { createTrip, respondTrip, manageTrip } from "@/server/courier/service";
import type { FormState } from "@/lib/form-state";

const val = (f: FormData, key: string) => String(f.get(key) ?? "").trim();
function cents(raw: string) {
  return /^\d{1,5}(\.\d{1,2})?$/.test(raw) ? Math.round(Number(raw) * 100) : undefined;
}
function refresh(result: { ok: true } | { ok: false; error: string }): FormState {
  if (!result.ok) return { error: result.error };
  revalidatePath("/courier"); revalidatePath("/admin/courier"); revalidatePath("/admin/revenue");
  return { message: "تم الحفظ." };
}
export async function newTripAction(_: FormState, f: FormData): Promise<FormState> {
  const { user } = await requireUser();
  if (!(await consumeRateLimit("courier:" + user.id, 10, 3600))) return { error: "وصلت للحد المؤقت للمحاولات. راجع مشاويرك." };
  return refresh(await createTrip(user, Object.fromEntries(["pickup", "dropoff", "detail", "pickupLat", "pickupLng", "dropoffLat", "dropoffLng"].map(k => [k, val(f, k)]))));
}
export async function tripResponseAction(_: FormState, f: FormData): Promise<FormState> {
  const { user } = await requireUser();
  const action = val(f, "op");
  if (action !== "accept" && action !== "cancel") return { error: "راجع العملية." };
  return refresh(await respondTrip(user, val(f, "id"), action, Number(val(f, "price"))));
}
export async function adminTripAction(_: FormState, f: FormData): Promise<FormState> {
  const { user } = await requirePermission("settings.manage");
  return refresh(await manageTrip(user, val(f, "id"), { action: val(f, "op"), price: cents(val(f, "price")), rider: cents(val(f, "rider")), driver: val(f, "driver"), confirmed: val(f, "confirmed") === "yes" }));
}
