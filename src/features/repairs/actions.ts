"use server";
import { requireRole } from "@/server/auth/guards";
import { consumeRateLimit } from "@/lib/rate-limit";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { enableRepair, requestRepair, updateRepair } from "@/server/repairs/service";
import { createRepairReturn } from "@/server/courier/service";

const val = (f: FormData, key: string) => String(f.get(key) ?? "").trim();
function refresh(result: { ok: true } | { ok: false; error: string }): FormState {
  if (!result.ok) return { error: result.error };
  revalidatePath("/account/repairs"); revalidatePath("/merchant/repairs"); revalidatePath("/courier"); revalidatePath("/admin/courier");
  return { message: "تم الحفظ." };
}
export async function repairVisibilityAction(_: FormState, f: FormData): Promise<FormState> {
  const { user } = await requireRole("MERCHANT");
  const result = await enableRepair(user, val(f, "enabled") === "yes");
  if (result.ok) { revalidatePath("/explore"); revalidatePath("/"); revalidatePath("/shops/[id]", "page"); }
  return refresh(result);
}
export async function newRepairAction(_: FormState, f: FormData): Promise<FormState> {
  const { user } = await requireRole("CUSTOMER");
  if (!(await consumeRateLimit("repair-new:" + user.id, 10, 3600))) return { error: "وصلت للحد المؤقت. حاول لاحقاً." };
  const result = await requestRepair(user, val(f,"shopId"), { device: val(f,"device"), issue: val(f,"issue"), deviceValue: val(f,"deviceValue") });
  if (!result.ok) return { error: result.error };
  refresh(result);
  redirect("/account/repairs");
}
export async function repairUpdateAction(_: FormState, f: FormData): Promise<FormState> {
  const { user } = await requireRole("CUSTOMER", "MERCHANT");
  if (!(await consumeRateLimit("repair-update:" + user.id, 120, 3600))) return { error: "وصلت للحد المؤقت. حاول لاحقاً." };
  const data = { op: val(f,"op"), condition: val(f,"condition"), diagnosis: val(f,"diagnosis"), price: val(f,"price"), date: val(f,"date"), report: val(f,"report"), expectedCost: val(f,"expectedCost"), revision: val(f,"revision") };
  return refresh(await updateRepair(user, val(f,"id"), data));
}
export async function repairReturnAction(_: FormState, f: FormData): Promise<FormState> {
  const { user } = await requireRole("CUSTOMER");
  if (!(await consumeRateLimit("courier:" + user.id, 10, 3600))) return { error: "وصلت للحد المؤقت للمشاوير." };
  return refresh(await createRepairReturn(user, val(f,"id"), { dropoff: val(f,"dropoff"), dropoffLat: val(f,"dropoffLat"), dropoffLng: val(f,"dropoffLng") }));
}
