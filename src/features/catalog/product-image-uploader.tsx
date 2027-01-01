"use client";
import { CatalogPhotoEditor } from "./catalog-photo-editor";

export function ProductImageUploader({ productId, hasImage, merchant = false, ai }: { productId: string; hasImage: boolean; merchant?: boolean; ai?: boolean }) {
  const uploadUrl = `/api/v1/products/${productId}/image`;
  return <CatalogPhotoEditor kind="product" productId={productId} uploadUrl={uploadUrl} previewUrl={merchant ? `/api/v1/merchant/products/${productId}/image` : uploadUrl} hasImage={hasImage} ai={ai} />;
}
