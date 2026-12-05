import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { loadBusinessTypes, loadShops } from "@/features/public/data";
import { ShopCard } from "@/features/public/shop-card";
import { requireRole } from "@/server/auth/guards";
import { listFavoriteShopIds } from "@/server/favorites/service";

export const metadata: Metadata = { title: "المفضلة" };

export default async function FavoritesPage() {
  const { user } = await requireRole("CUSTOMER");
  const ids = await listFavoriteShopIds(user);
  const [shops, types] = await Promise.all([ids.length ? loadShops({ ids }) : Promise.resolve([]), loadBusinessTypes()]);
  const order = new Map(ids.map((id, i) => [id, i]));
  shops.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)); // newest saved first
  const label = (code: string) => types.find((t) => t.code === code)?.nameAr;
  return (
    <>
      <PageHeader title="المفضلة" description="المحلات اللي حفظتها، علشان تطلب منها بضغطة." />
      {shops.length === 0 ? (
        <EmptyState
          icon="heart"
          title="لسه مفيش محلات في المفضلة"
          action={<Link href="/explore" className="rounded-control bg-brand px-4 py-2 font-bold text-white">تصفّح المحلات</Link>}
        >
          افتح صفحة أي محل ودوس «ضيف للمفضلة»، وهتلاقيه هنا على طول.
        </EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shops.map((s) => {
            const typeLabel = label(s.businessType);
            return (
              <li key={s.id}>
                <ShopCard shop={s} {...(typeLabel ? { typeLabel } : {})} />
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
