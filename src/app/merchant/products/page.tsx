import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, Notice } from "@/components/ui/states";
import { LinkButton } from "@/components/ui/link-button";
import { PageHeader } from "@/components/ui/page-header";
import { SafeImage } from "@/components/ui/safe-image";
import { formatEgp } from "@/lib/money";
import { requireRole } from "@/server/auth/guards";
import { listOwnProducts } from "@/server/catalog/products";
import { getOwnMerchant } from "@/server/merchants/service";
import { archiveProductAction, toggleAvailabilityAction } from "../actions";

export const metadata: Metadata = { title: "المنتجات" };

export default async function MerchantProductsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { user } = await requireRole("MERCHANT");
  const shop = await getOwnMerchant(user);
  if (shop?.status !== "APPROVED") {
    return (
      <>
        <PageHeader title="المنتجات" />
        <Notice tone="warning">تُدار المنتجات بعد اعتماد نشاطك من الإدارة.</Notice>
      </>
    );
  }
  const products = await listOwnProducts(user);
  const { page } = await searchParams;
  const last = Math.max(1, Math.ceil(products.length / 60));
  const current = /^\d{1,5}$/.test(page ?? "") ? Math.max(1, Math.min(last, Number(page))) : 1;
  return (
    <>
      {/* Full document navigation is required to activate the route-specific camera Permissions-Policy. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <PageHeader title="المنتجات" description="أضف منتجاتك وعدّل أسعارها وتوفرها." actions={<div className="flex flex-wrap gap-2"><a href="/merchant/products/bulk" className="inline-flex h-11 items-center justify-center rounded-control bg-accent px-5 font-bold text-navy-950">استيراد وتعديل بالجملة</a><LinkButton href="/merchant/products/new" variant="outline">إضافة منتج</LinkButton></div>} />
      {products.length === 0 ? (
        <EmptyState icon="store" title="لا توجد منتجات بعد" action={<LinkButton href="/merchant/products/new">أضف أول منتج</LinkButton>}>
          المنتجات تظهر للعملاء فور إضافتها.
        </EmptyState>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {products.slice((current - 1) * 60, current * 60).map((p) => (
            <li key={p.id}>
              <Card className="flex gap-3 p-3">
                <SafeImage alt="" src={p.imageKey ? `/api/v1/merchant/products/${p.id}/image` : null} fallbackIcon="box" className="size-20 shrink-0 rounded-control" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{p.nameAr}</p>
                      <p className="text-xs text-ink-muted">{p.category.nameAr}</p>
                    </div>
                    <Badge tone={p.isAvailable && p.stockQuantity !== 0 ? "success" : "neutral"}>{p.stockQuantity === 0 ? "نفد المخزون" : p.isAvailable ? "متاح" : "غير متاح"}</Badge>
                  </div>
                  <p className="num font-bold">{formatEgp(p.priceCents)}</p><p className="text-xs text-ink-muted">المخزون: {p.stockQuantity ?? "غير متتبع"}</p>
                  <div className="flex flex-wrap gap-2">
                    <LinkButton href={`/merchant/products/${p.id}`} size="sm" variant="outline">تعديل</LinkButton>
                    <form action={toggleAvailabilityAction}>
                      <input type="hidden" name="productId" value={p.id} />
                      <input type="hidden" name="available" value={p.isAvailable ? "false" : "true"} />
                      <Button type="submit" size="sm" variant="secondary">{p.isAvailable ? "إيقاف مؤقت" : "إتاحة"}</Button>
                    </form>
                    <form action={archiveProductAction}>
                      <input type="hidden" name="productId" value={p.id} />
                      <Button type="submit" size="sm" variant="ghost">أرشفة</Button>
                    </form>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {last > 1 && <nav aria-label="صفحات المنتجات" className="flex items-center justify-center gap-3">
        {current > 1 && <LinkButton href={`/merchant/products?page=${current - 1}`} variant="outline" size="sm">السابق</LinkButton>}
        <span className="text-sm">صفحة {current} من {last}</span>
        {current < last && <LinkButton href={`/merchant/products?page=${current + 1}`} variant="outline" size="sm">التالي</LinkButton>}
      </nav>}
    </>
  );
}
