"use server";
import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { requirePermission } from "@/server/auth/guards";
import { confirmRocketReceipt } from "@/server/delivery-finance/service";

export async function recordReceiptAction(_state: FormState, data: FormData): Promise<FormState> {
  const { user } = await requirePermission("settlements.manage");
  const id = String(data.get("id") ?? "");
  const ref = String(data.get("reference") ?? "");
  if (data.get("received") !== "yes") return { error: "أكّد استلام المبلغ فعليًا أولًا." };
  try {
    if (!(await confirmRocketReceipt(user, id, ref))) return { error: "البيانات غير صالحة أو تمت التسوية بالفعل. حدّث الصفحة." };
    revalidatePath("/admin/delivery-finance");
    revalidatePath("/admin/revenue");
    return { message: "تم تسجيل التحصيل." };
  } catch {
    return { error: "تعذّر تسجيل التحصيل. حاول مرة أخرى." };
  }
}
