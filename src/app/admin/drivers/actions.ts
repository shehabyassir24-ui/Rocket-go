"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { parseVehicleType } from "@/lib/vehicles";
import { requirePermission } from "@/server/auth/guards";
import { createDriverByAdmin } from "@/server/drivers/service";
import { AuthorizationError } from "@/server/errors";
import { DENIED_ERROR, DRIVER_MESSAGES, GENERIC_ERROR } from "@/features/shared/messages";

const get = (formData: FormData, name: string) => {
  const v = formData.get(name);
  return typeof v === "string" ? v.trim() : "";
};

/** Only the admin adds platform drivers; they choose the vehicle type. */
export async function adminCreateDriverAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requirePermission("users.manage");
  const vehicleType = parseVehicleType(get(formData, "vehicleType"));
  if (!vehicleType) return { error: "اختر نوع المركبة." };
  try {
    const result = await createDriverByAdmin(user, { name: get(formData, "name"), phone: get(formData, "phone"), password: get(formData, "password"), vehicleType });
    if (!result.ok) return { error: DRIVER_MESSAGES[result.error] ?? GENERIC_ERROR };
    revalidatePath("/admin/drivers");
    return { message: "تم إنشاء حساب السائق. يقدر يدخل دلوقتي برقمه وكلمة المرور اللي اديتهاله." };
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: DENIED_ERROR };
    console.error(error);
    return { error: GENERIC_ERROR };
  }
}
