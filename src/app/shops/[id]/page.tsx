import { catalogPicture } from "@/lib/images/catalog";
import { siteUrl } from "@/lib/site-url";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/layout/site-shell";
import { Stars } from "@/components/rocket/stars";
import { Icon, type IconName } from "@/components/ui/icon";
import { EmptyState, Notice } from "@/components/ui/states";
import { TabLinks } from "@/components/ui/tab-links";
import { getPublicShopMeta } from "@/server/catalog/public";
import { formatDateTime, formatNumber } from "@/lib/format";
import { categoryStyle } from "@/features/public/category-style";
import { loadBusinessTypes, loadCategories, loadShopPage } from "@/features/public/data";
import { OrderInWords } from "@/features/public/order-in-words";
import { ProductRow } from "@/features/public/product-row";
import type { ShopReviewsView } from "@/features/public/types";
import { FavoriteButton } from "@/features/growth/favorite-button";
import { ShareButton } from "@/features/growth/share-tools";
import { getEnv } from "@/lib/env";
import { getCurrentSession } from "@/server/auth/session";
import { isFavoriteShop } from "@/server/favorites/service";

/** Each shop appears in search results and link previews under its own name, description and picture. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const shop = await getPublicShopMeta(id).catch(() => null);
  if (!shop) return { title: "تفاصيل النشاط" };
  const description = (shop.description?.replace(/\s+/g, " ").trim() || `اطلب من ${shop.name} على Rocket وتابع طلبك لحد باب بيتك.`).slice(0, 160);
  return {
    title: shop.name,
    description,
    alternates: { canonical: `/shops/${id}` },
    openGraph: { title: `${shop.name} | Rocket`, description, url: `/shops/${id}`, ...(shop.hasImage ? { images: [{ url: `/api/v1/shops/${id}/image`, alt: shop.name }] } : {}) },
  };
}

const pill = "inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold transition-colors hover:bg-white/15";

function ContactLink({ href, icon, label, external, ltr }: { href: string; icon: IconName; label: string; external?: boolean; ltr?: boolean }) {
  return (
    <li>
      <a href={href} className={pill} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        <Icon name={icon} className="size-4 text-accent" />
        <span dir={ltr ? "ltr" : undefined} className={ltr ? "num" : undefined}>{label}</span>
      </a>
    </li>
  );
}

function ReviewsSection({ data }: { data: ShopReviewsView }) {
  const { summary, reviews } = data;
  return (
    <section aria-labelledby="reviews-title" className="flex flex-col gap-4">
      <h2 id="reviews-title" className="text-xl font-bold tracking-tight sm:text-2xl">تقييمات العملاء</h2>
      {summary.count === 0 ? (
        <EmptyState icon="star" title="لا توجد تقييمات بعد">التقييم متاح للعملاء بعد استلام طلبهم من هذا النشاط.</EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
          <div className="flex flex-col gap-3 self-start rounded-card border border-line bg-surface p-5">
            <p className="flex items-end gap-2"><span className="num text-5xl font-bold leading-none">{formatNumber(summary.average)}</span><span className="pb-1 text-sm text-ink-muted">من ٥</span></p>
            <Stars value={summary.average} size="size-5" />
            <p className="num text-sm text-ink-muted">{formatNumber(summary.count)} تقييم</p>
            <ul className="mt-1 flex flex-col gap-1.5">
              {summary.breakdown.map((b) => (
                <li key={b.stars} className="flex items-center gap-2 text-xs">
                  <span className="num w-3 text-ink-muted">{formatNumber(b.stars)}</span>
                  <Icon name="star" className="size-3 fill-accent text-accent" />
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-canvas"><span className="block h-full rounded-full bg-accent" style={{ width: `${summary.count ? (b.count / summary.count) * 100 : 0}%` }} /></span>
                  <span className="num w-6 text-end text-ink-faint">{formatNumber(b.count)}</span>
                </li>
              ))}
            </ul>
          </div>
          <ul className="flex flex-col gap-3">
            {reviews.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span className="flex size-8 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white">{r.author.slice(0, 1)}</span>
                    <span className="font-bold">{r.author}</span>
                  </span>
                  <Stars value={r.rating} size="size-3.5" />
                </div>
                {r.comment ? <p className="whitespace-pre-line text-sm leading-relaxed text-ink-muted">{r.comment}</p> : null}
                <p className="num text-xs text-ink-faint">{formatDateTime(r.createdAt)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export default async function ShopPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ c?: string; q?: string; page?: string }> }) {
  const { id } = await params;
  const { c, q = "", page: rawPage } = await searchParams;
  const pageNumber = /^\d{1,5}$/.test(rawPage ?? "") ? Math.max(1, Math.min(10000, Number(rawPage))) : 1;
  const [categories, types] = await Promise.all([loadCategories(), loadBusinessTypes()]);
  const categoryId = categories.find((x) => x.id === c)?.id;
  const term = q.trim().slice(0, 60);
  const page = await loadShopPage(id.slice(0, 64), { ...(term ? { q: term } : {}), ...(categoryId ? { categoryId } : {}), page: pageNumber });
  if (!page) notFound();
  const { shop, products, contact, reviews } = page;
  const typeLabel = types.find((t) => t.code === shop.businessType)?.nameAr;
  const style = categoryStyle(shop.businessType);
  const base = `/shops/${shop.id}`;
  const qs = (extra: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(extra)) if (v) params.set(k, v);
    const s = params.toString();
    return s ? `${base}?${s}` : base;
  };
  const session = await getCurrentSession();
  const isCustomerOrGuest = !session || session.user.role === "CUSTOMER";
  const favorite = session?.user.role === "CUSTOMER" ? await isFavoriteShop(session.user.id, shop.id) : false;
  const shopUrl = `${siteUrl(getEnv().APP_URL)}/shops/${shop.id}`;
  const shareText = `جرّب تطلب من ${shop.name} على Rocket، والطلب بيوصلك لحد البيت 🚀`;
  const SOCIAL = [["facebook", "فيسبوك", "externalLink"], ["instagram", "إنستجرام", "externalLink"], ["tiktok", "تيك توك", "externalLink"], ["website", "الموقع", "externalLink"]] as const;

  return (
    <SiteShell>
      <section className="rocket-hero relative overflow-hidden bg-navy-900 text-white">
        <div className="relative mx-auto flex w-full max-w-page flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row md:items-center">
          <div className="dot-grid-light flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-sheet border border-white/10 bg-navy-800 text-accent sm:size-32">
            {shop.hasImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img {...catalogPicture("shop", shop.id, shop.imageRevision, [256, 320, 480], "128px")} width={256} height={144} alt="" fetchPriority="high" decoding="async" className="size-full object-contain" />
            ) : (
              <Icon name={style.icon} className="size-12" />
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className={shop.isOpen && shop.orderAvailable !== false ? "inline-flex items-center gap-1.5 rounded-full bg-success px-2.5 py-1 text-white" : "inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-silver"}>
                <span className="size-1.5 rounded-full bg-current" />
                {shop.isOpen && shop.orderAvailable !== false ? "مفتوح الآن" : shop.busy ? "مشغول دلوقتي" : shop.isOpen ? "الطلبات متوقفة" : "مغلق الآن"}
              </span>
              {typeLabel ? <span className="rounded-full bg-white/10 px-2.5 py-1 text-silver">{typeLabel}</span> : null}
            </div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{shop.name}</h1>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-silver">
              {reviews.summary.count > 0 ? (
                <a href="#reviews-title" className="inline-flex items-center gap-2 hover:text-white">
                  <Stars value={reviews.summary.average} />
                  <span className="num font-bold text-white">{formatNumber(reviews.summary.average)}</span>
                  <span className="num">({formatNumber(reviews.summary.count)} تقييم)</span>
                </a>
              ) : (
                <span className="inline-flex items-center gap-1.5"><Icon name="star" className="size-4" />لا توجد تقييمات بعد</span>
              )}
              {shop.address ? <span className="inline-flex items-center gap-1.5"><Icon name="pin" className="size-4" />{shop.address}</span> : null}
              {shop.prepMinutes ? <span className="inline-flex items-center gap-1.5"><Icon name="clock" className="size-4" />التجهيز حوالي <span className="num">{formatNumber(shop.prepMinutes)}</span> دقيقة</span> : null}
            </div>
            {shop.description ? <p className="max-w-2xl whitespace-pre-line leading-relaxed text-silver">{shop.description}</p> : null}
            <div className="flex flex-wrap gap-2">
              {isCustomerOrGuest ? <FavoriteButton merchantId={shop.id} favorite={favorite} className={pill} /> : null}
              <ShareButton title={shop.name} text={shareText} url={shopUrl} className={pill} label="شارك المحل" />
              {shop.phoneRepairEnabled ? <a href={`${base}/repair`} className={pill}><Icon name="smartphone" className="size-4 text-accent" />صيانة الموبايلات</a> : null}
              {isCustomerOrGuest ? <a href="#words" className={pill}><Icon name="messageCircle" className="size-4 text-accent" />اطلب بكلماتك</a> : null}
            </div>
            {contact.phones.length > 0 || SOCIAL.some(([key]) => contact.social[key]) ? (
              <ul className="flex flex-wrap gap-2" aria-label="التواصل مع النشاط">
                {contact.phones.map((ph) => <ContactLink key={ph} href={`tel:${ph}`} icon="phone" label={ph} ltr />)}
                {SOCIAL.map(([key, label, icon]) => {
                  const href = contact.social[key];
                  return href ? <ContactLink key={key} href={href} icon={icon} label={label} external /> : null;
                })}
              </ul>
            ) : null}
          </div>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-page gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex min-w-0 flex-col gap-5">
          {(!shop.isOpen || shop.orderAvailable === false) ? <Notice tone="warning">{shop.busy ? "المحل عنده ضغط ووقّف استقبال الطلبات شوية. تقدر تتصفح القائمة وترجع بعد شوية." : shop.isOpen ? "المحل لا يستقبل طلبات مبيعات حاليًا. تقدر تتصفح القائمة وترجع لاحقًا." : "النشاط مغلق الآن. يمكنك تصفح القائمة والطلب عند فتحه."}</Notice> : null}

          <form action={base} role="search" className="flex items-center gap-2 rounded-full border border-line bg-surface p-1.5">
            {categoryId ? <input type="hidden" name="c" value={categoryId} /> : null}
            <label htmlFor="menu-q" className="sr-only">ابحث في القائمة</label>
            <Icon name="search" className="ms-3 size-4 text-ink-faint" />
            <input id="menu-q" name="q" defaultValue={term} maxLength={60} placeholder="ابحث في قائمة هذا النشاط" className="h-10 min-w-0 flex-1 bg-transparent text-sm focus:outline-none" />
            <button type="submit" className="h-10 rounded-full bg-navy-900 px-5 text-sm font-bold text-white hover:bg-navy-800">بحث</button>
          </form>

          {categories.length > 0 ? (
            <TabLinks
              label="تصنيفات القائمة"
              items={[
                { href: qs({ q: term || undefined }), label: "الكل", active: !categoryId },
                ...categories.map((x) => ({ href: qs({ c: x.id, q: term || undefined }), label: x.label, active: categoryId === x.id })),
              ]}
            />
          ) : null}

          {products.length === 0 ? (
            <EmptyState icon="box" title="لا توجد منتجات مطابقة">{term || categoryId ? "جرّب إزالة التصفية أو تغيير البحث." : "لم يضف هذا النشاط منتجات بعد."}</EmptyState>
          ) : (
            <ul className="grid gap-3 xl:grid-cols-2">
              {products.map((p) => (
                <ProductRow key={p.id} product={p} merchantId={shop.id} merchantName={shop.name} />
              ))}
            </ul>
          )}
          {(pageNumber > 1 || page.hasMore) ? <nav aria-label="صفحات المنتجات" className="flex items-center justify-center gap-5 text-sm font-semibold">
            {pageNumber > 1 ? <Link href={qs({ c: categoryId, q: term, page: String(pageNumber - 1) })}>السابق</Link> : null}
            <span>صفحة {pageNumber}</span>
            {page.hasMore ? <Link href={qs({ c: categoryId, q: term, page: String(pageNumber + 1) })}>التالي</Link> : null}
          </nav> : null}
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          {isCustomerOrGuest ? <OrderInWords shopName={shop.name} shopId={shop.id} signedIn={Boolean(session)} open={shop.isOpen && shop.orderAvailable !== false} /> : null}
          <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-5 text-sm">
            <p className="font-bold">طريقة الطلب</p>
            {[
              { icon: "cart" as const, t: "أضف المنتجات لسلتك، وتقدر تجمع أكثر من نشاط." },
              { icon: "wallet" as const, t: "حوّل المبلغ بفودافون كاش أو إنستا باي وأرفق الإيصال." },
              { icon: "truck" as const, t: "تابع طلبك لحظة بلحظة لحد ما يوصلك." },
            ].map((s) => (
              <p key={s.t} className="flex items-start gap-2.5 text-ink-muted"><Icon name={s.icon} className="mt-0.5 size-4 shrink-0 text-accent-deep" />{s.t}</p>
            ))}
          </div>
        </aside>

        <div className="lg:col-span-2">
          <ReviewsSection data={reviews} />
        </div>
      </div>
    </SiteShell>
  );
}
