import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { LinkButton } from "@/components/ui/link-button";
import { Notice } from "@/components/ui/states";
import { requireRole } from "@/server/auth/guards";
import { listOwnProducts, listUsableCategories } from "@/server/catalog/products";
import { getOwnMerchant } from "@/server/merchants/service";
import { aiConfigured } from "@/server/catalog/extract";
import { BulkCatalog } from "./bulk-catalog";

export const metadata: Metadata = { title: "استيراد وإدارة المنتجات بالجملة" };
export default async function BulkCatalogPage() {
  const { user } = await requireRole("MERCHANT");
  const shop = await getOwnMerchant(user);
  if (shop?.status !== "APPROVED") return <Notice tone="warning">تُدار المنتجات بعد اعتماد نشاطك.</Notice>;
  const [products, categories] = await Promise.all([listOwnProducts(user), listUsableCategories()]);
  return <>
    <PageHeader title="إدارة الكتالوج بالجملة" description="استورد المنتجات، أو حدّث أسعار ومخزون منتجاتك من مكان واحد." actions={<LinkButton href="/merchant/products" variant="outline">المنتجات</LinkButton>} />
    <BulkCatalog categories={categories} aiEnabled={aiConfigured()} initial={products.map(p => ({
      id: p.id, version: p.updatedAt.toISOString(), name: p.nameAr, description: p.description ?? "",
      price: (p.priceCents / 100).toFixed(2), categoryId: p.categoryId, barcode: p.barcode ?? "",
      stock: p.stockQuantity === null ? "" : String(p.stockQuantity), isAvailable: p.isAvailable,
    }))} />
  </>;
}
