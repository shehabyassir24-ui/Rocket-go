"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { parseHoursFields } from "@/lib/catalog/opening-hours";
import type { FormState } from "@/lib/form-state";
import { requireRole } from "@/server/auth/guards";
import { archiveProduct, createProduct, setProductAvailability, updateProduct } from "@/server/catalog/products";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { resubmitOwnMerchant, saveOwnMerchant } from "@/server/merchants/service";
import { PAUSE_CHOICES, setPrepMinutes, setShopPause } from "@/server/merchants/availability";

const GENERIC = "حدث خطأ غير متوقع. حاول مرة أخرى.";
const DENIED = "غير مسموح. تأكد أن نشاطك معتمد.";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function failure(error: unknown): FormState {
  if (error instanceof AuthorizationError) return { error: DENIED };
  if (error instanceof NotFoundError) return { error: "العنصر غير موجود." };
  console.error(error);
  return { error: GENERIC };
}

// ───────────── shop profile ─────────────

export async function saveMerchantAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireRole("MERCHANT");
  try {
    const hours = parseHoursFields((name) => text(formData, name));
    const result = await saveOwnMerchant(
      user,
      {
        name: text(formData, "name"),
        description: text(formData, "description"),
        businessType: text(formData, "businessType"),
        phone: text(formData, "phone"),
        address: text(formData, "address"),
        lat: text(formData, "lat"),
        lng: text(formData, "lng"),
      },
      hours.ok ? hours.value : {}, // {} fails validation inside the service, so bad hours are reported there
      {
        phones: text(formData, "phones"),
        whatsapp: text(formData, "whatsapp"),
        facebook: text(formData, "facebook"),
        instagram: text(formData, "instagram"),
        tiktok: text(formData, "tiktok"),
        website: text(formData, "website"),
        payVodafoneCash: text(formData, "payVodafoneCash"),
        payInstapay: text(formData, "payInstapay"),
      },
    );
    if (!result.ok) {
      if (result.error === "LOCKED") return { error: "لا يمكن تعديل البيانات في حالتها الحالية." };
      return { fieldErrors: result.errors };
    }
    revalidatePath("/merchant");
    revalidatePath("/shops", "layout");
    return { message: result.created ? "تم إرسال نشاطك للمراجعة. سنخبرك بالنتيجة." : "تم حفظ التعديلات." };
  } catch (error) {
    return failure(error);
  }
}

export async function resubmitMerchantAction(): Promise<void> {
  const { user } = await requireRole("MERCHANT");
  await resubmitOwnMerchant(user);
  revalidatePath("/merchant");
  redirect("/merchant");
}

// ───────────── products ─────────────

const idSchema = z.string().min(1).max(64);

function productFields(formData: FormData) {
  return {
    name: text(formData, "name"),
    description: text(formData, "description"),
    price: text(formData, "price"),
    categoryId: text(formData, "categoryId"),
    isAvailable: formData.get("isAvailable") === "on",
    barcode: text(formData, "barcode"),
    stock: text(formData, "stock"),
  };
}

function productFailure(result: Awaited<ReturnType<typeof createProduct>>): FormState {
  if (result.ok) return { message: "تم الحفظ." };
  if (result.error === "CATEGORY_UNAVAILABLE") return { fieldErrors: { categoryId: "هذا التصنيف غير متاح." } };
  return { fieldErrors: result.errors };
}

export async function createProductAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireRole("MERCHANT");
  let id: string;
  try {
    const result = await createProduct(user, productFields(formData));
    if (!result.ok) return productFailure(result);
    if (!result.id) return { error: GENERIC };
    id = result.id;
    revalidatePath("/merchant");
  } catch (error) {
    return failure(error);
  }
  redirect(`/merchant/products/${id}`);
}

export async function updateProductAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireRole("MERCHANT");
  try {
    const id = idSchema.safeParse(formData.get("productId"));
    if (!id.success) return { error: GENERIC };
    const result = await updateProduct(user, id.data, productFields(formData), text(formData, "version") || undefined);
    if (result.ok) revalidatePath("/merchant");
    return productFailure(result);
  } catch (error) {
    return failure(error);
  }
}

async function productCommand(formData: FormData, run: (userId: Awaited<ReturnType<typeof requireRole>>["user"], id: string) => Promise<void>): Promise<void> {
  const { user } = await requireRole("MERCHANT");
  const id = idSchema.safeParse(formData.get("productId"));
  if (!id.success) redirect("/merchant/products");
  try {
    await run(user, id.data);
  } catch (error) {
    if (!(error instanceof AuthorizationError || error instanceof NotFoundError)) throw error;
  }
  revalidatePath("/merchant/products");
  redirect("/merchant/products");
}

export async function toggleAvailabilityAction(formData: FormData): Promise<void> {
  const next = formData.get("available") === "true";
  await productCommand(formData, (user, id) => setProductAvailability(user, id, next));
}

export async function archiveProductAction(formData: FormData): Promise<void> {
  await productCommand(formData, (user, id) => archiveProduct(user, id));
}

/** Open / busy switch on the shop's dashboard. */
export async function shopPauseAction(formData: FormData): Promise<void> {
  const { user } = await requireRole("MERCHANT");
  const raw = String(formData.get("pause") ?? "");
  const minutes = Number(raw);
  const pause = raw === "resume" ? null : raw === "reopen" ? "reopen" : (PAUSE_CHOICES as readonly number[]).includes(minutes) ? (minutes as (typeof PAUSE_CHOICES)[number]) : undefined;
  if (pause === undefined) return;
  await setShopPause(user, pause);
  revalidatePath("/merchant");
}

export async function prepTimeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireRole("MERCHANT");
  const raw = String(formData.get("prepMinutes") ?? "").trim();
  const minutes = raw === "" ? null : Number(raw);
  const result = await setPrepMinutes(user, minutes === null || Number.isFinite(minutes) ? minutes : -1);
  if (!result.ok) return { error: "اكتب وقت من 1 لـ 240 دقيقة، أو سيبه فاضي." };
  revalidatePath("/merchant");
  return { message: "اتحفظ وقت التجهيز." };
}
