import Link from "next/link";
import { catalogPicture } from "@/lib/images/catalog";
import { RatingPill } from "@/components/rocket/stars";
import { Icon } from "@/components/ui/icon";
import { SafeImage } from "@/components/ui/safe-image";
import { cn } from "@/lib/cn";
import { categoryStyle } from "./category-style";
import type { ShopSummary } from "./types";

export function ShopCard({ shop, typeLabel, repair = false }: { shop: ShopSummary; typeLabel?: string; repair?: boolean }) {
  const style = categoryStyle(shop.businessType);
  const takingOrders = shop.isOpen && (repair || shop.orderAvailable !== false);
  return (
    <Link
      prefetch={false}
      href={repair ? `/shops/${shop.id}/repair` : `/shops/${shop.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface motion-safe:transition-transform duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-pop"
    >
      <div className="relative overflow-hidden">
        <SafeImage alt="" {...(shop.hasImage ? catalogPicture("shop", shop.id, shop.imageRevision, [256, 320, 480, 640, 960], "(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw") : { src: null })} width={480} height={270} fallbackIcon={style.icon} fit="contain" className="dot-grid-light aspect-video w-full bg-navy-900 text-accent transition-transform duration-300 group-hover:scale-105" />
        <span className={cn("absolute start-3 top-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold", takingOrders ? "bg-white/95 text-success-ink" : "bg-white/90 text-ink-muted")}>
          <span className={cn("size-1.5 rounded-full", takingOrders ? "bg-success" : "bg-ink-faint")} />
          {takingOrders ? "مفتوح الآن" : shop.busy ? "مشغول دلوقتي" : shop.isOpen ? "الطلبات متوقفة" : "مغلق الآن"}
        </span>
        {shop.featured ? (
          <span className="absolute end-3 top-3 inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-navy-950 shadow-gold">
            <Icon name="award" className="size-3.5" />مميز
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 text-base font-bold text-ink group-hover:text-accent-deep">{shop.name}</h3>
          <RatingPill rating={shop.rating} className="shrink-0 pt-0.5" />
        </div>
        {typeLabel ? <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted"><Icon name={style.icon} className="size-3.5 text-accent-deep" />{typeLabel}</p> : null}
        {shop.description ? <p className="line-clamp-2 text-sm text-ink-muted">{shop.description}</p> : null}
        {shop.address ? (
          <p className="mt-auto flex items-center gap-1.5 border-t border-line pt-3 text-xs text-ink-muted">
            <Icon name="pin" className="size-3.5" />
            <span className="truncate">{shop.address}</span>
          </p>
        ) : null}
      </div>
    </Link>
  );
}
