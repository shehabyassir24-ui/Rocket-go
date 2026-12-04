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
import { emptyWeek, validateOpeningHours, type OpeningHours } from "@/lib/catalog/opening-hours";
import { requireRole } from "@/server/auth/guards";
import { listBusinessTypes } from "@/server/catalog/categories";
import { getOwnMerchant } from "@/server/merchants/service";
import { ProfileForm, type ProfileDefaults } from "../profile-form";
import { ShopPicture } from "../shop-picture";

export const metadata: Metadata = { title: "بيانات النشاط" };

function weekFrom(json: unknown): OpeningHours {
  if (json === null || json === undefined) return emptyWeek();
  const parsed = validateOpeningHours(json);
  return parsed.ok ? parsed.value : emptyWeek();
}

export default async function MerchantProfilePage() {
  const { user } = await requireRole("MERCHANT");
  const [shop, businessTypes] = await Promise.all([getOwnMerchant(user), listBusinessTypes(true)]);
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
      {!canEdit ? <Notice tone="warning">لا يمكن تعديل البيانات في حالتها الحالية.</Notice> : null}
      {shop ? (
        <Card className="max-w-3xl">
          <ShopPicture hasImage={Boolean(shop.imageKey)} canEdit={canEdit} />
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
