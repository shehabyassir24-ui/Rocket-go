"use client";
import { CatalogPhotoEditor } from "@/features/catalog/catalog-photo-editor";

export function ShopPicture({ hasImage, canEdit, ai }: { hasImage: boolean; canEdit: boolean; ai: boolean }) {
  return <div className="flex flex-col gap-3"><h2 className="font-bold">صورة النشاط</h2><CatalogPhotoEditor kind="shop" uploadUrl="/api/v1/merchant/shop/image" previewUrl="/api/v1/merchant/shop/image" hasImage={hasImage} canEdit={canEdit} ai={ai} /></div>;
}
