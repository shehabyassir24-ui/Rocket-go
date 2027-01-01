import { PushSettingRow } from "@/features/pwa/push-toggle";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { setAlerts, whatsappConfigured } from "@/server/notifications/whatsapp";
import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/states";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { EmailSection } from "@/features/shared/email-section";
import { PhonePanel } from "@/features/shared/phone-panel";
import { MERCHANT_STATUS } from "@/features/shared/status";
import { canEditOwnProfile } from "@/lib/catalog/catalog-policy";
import { parseSocialLinks } from "@/lib/catalog/shop-contact";
import { alwaysOpenWeek, emptyWeek, validateOpeningHours, type OpeningHours } from "@/lib/catalog/opening-hours";
import { requireRole } from "@/server/auth/guards";
import { listBusinessTypes } from "@/server/catalog/categories";
import { getOwnMerchant } from "@/server/merchants/service";
import { ProfileForm, type ProfileDefaults } from "../profile-form";
import { photoAIConfigured } from "@/server/catalog/photo-ai";
import { ShopPicture } from "../shop-picture";

export const metadata: Metadata = { title: "بيانات النشاط" };

function weekFrom(json: unknown): OpeningHours {
  if (json === null || json === undefined) return alwaysOpenWeek();
  const parsed = validateOpeningHours(json);
  return parsed.ok ? parsed.value : emptyWeek();
}

async function toggleAlerts(form: FormData) {
  "use server";
  const { user } = await requireRole("MERCHANT");
  const ok = await setAlerts(user, form.get("enabled") === "yes");
  revalidatePath("/merchant/profile");
  if (!ok) redirect("/merchant/profile?verify=1");
  redirect("/merchant/profile");
}

export default async function MerchantProfilePage({ searchParams }: { searchParams: Promise<{ verify?: string }> }) {
  const verify = (await searchParams).verify;
  const { user } = await requireRole("MERCHANT");
  const [shop, businessTypes] = await Promise.all([getOwnMerchant(user), listBusinessTypes(true)]);
  const subscribed = Boolean(shop?.whatsappOptInAt && shop.whatsappOptInPhone === user.phone);
  const canEdit = !shop || canEditOwnProfile(user, shop);
  const defaults: ProfileDefaults = {
    name: shop?.name ?? "",
    description: shop?.description ?? "",
    businessType: shop?.businessType ?? "",
    phone: shop?.phone ?? "",
    address: shop?.address ?? "",
    lat: shop?.lat?.toString() ?? "",
    lng: shop?.lng?.toString() ?? "",
    hours: weekFrom(shop?.openingHours),
    phones: (shop?.contactPhones ?? []).join("\n"),
    payVodafoneCash: shop?.payVodafoneCash ? shop.payVodafoneCash.replace(/^\+20/, "0") : "",
    payInstapay: shop?.payInstapay ? shop.payInstapay.replace(/^\+20/, "0") : "",
    ...(() => {
      const links = parseSocialLinks(shop?.socialLinks);
      return { whatsapp: links.whatsapp ?? "", facebook: links.facebook ?? "", instagram: links.instagram ?? "", tiktok: links.tiktok ?? "", website: links.website ?? "" };
    })(),
  };
  return (
    <>
      <PageHeader
        title="بيانات النشاط وساعات العمل"
        actions={shop ? <Badge tone={MERCHANT_STATUS[shop.status].tone}>{MERCHANT_STATUS[shop.status].label}</Badge> : undefined}
      />
      <Card className="max-w-3xl">
        <h2 className="font-bold">تنبيهات الطلبات والرسائل</h2>
        <ul><PushSettingRow merchant /></ul>
      </Card>
      {shop && ((shop.status === "APPROVED" && whatsappConfigured()) || subscribed) ? (
        <Card className="max-w-3xl">
          <h2 className="font-bold">تنبيهات الطلبات على واتساب</h2>
          <p className="my-2 text-sm">هيجيلك تنبيه على رقم حسابك <bdi dir="ltr">{user.phone}</bdi> مع لينك تفتح منه الطلب. الرد والتجهيز على روكيت.</p>
          {!whatsappConfigured() ? <Notice tone="warning">الإرسال لسه مش مفعّل على المنصة. هنحفظ اختيارك للطلبات الجديدة بعد التفعيل.</Notice> : null}
          {verify && !subscribed ? <Notice tone="warning">راجع رقم حسابك وحالة اعتماد المحل وحاول تاني.</Notice> : null}
          <form action={toggleAlerts}>
            <button className="my-2 rounded-control bg-accent px-4 py-3 font-bold text-navy-950" name="enabled" value={subscribed ? "no" : "yes"}>
              {subscribed ? "إيقاف تنبيهات واتساب" : "ده رقم واتساب بتاعي وأوافق على تنبيهات الطلبات"}
            </button>
          </form>
        </Card>
      ) : null}
      {!canEdit ? <Notice tone="warning">لا يمكن تعديل البيانات في حالتها الحالية.</Notice> : null}
      {shop ? (
        <Card className="max-w-3xl">
          <ShopPicture hasImage={Boolean(shop.imageKey)} canEdit={canEdit} ai={shop.status === "APPROVED" && photoAIConfigured()} />
        </Card>
      ) : null}
      <Card className="max-w-3xl">
        <ProfileForm defaults={defaults} businessTypes={businessTypes.map((t) => ({ code: t.code, nameAr: t.nameAr }))} canEdit={canEdit} />
      </Card>
      <div className="max-w-3xl">
        <PhonePanel phone={user.phone} />
        <EmailSection userId={user.id} />
      </div>
    </>
  );
}
