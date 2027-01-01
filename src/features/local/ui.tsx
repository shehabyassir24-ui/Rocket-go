import Link from "next/link";
import { SiteShell } from "@/components/layout/site-shell";
import { media } from "./data";
import type { LocalAd } from "@prisma/client";
import { AdTile } from "./client";
export type Params = Promise<Record<string, string | undefined>>;
export function Frame({ title, children, error }: { title: string; children: React.ReactNode; error?: string }) {
  return (
    <SiteShell>
      <div className="lc mx-auto w-full max-w-5xl px-4 py-6">
        <Link href="/" className="text-sm text-ink-muted">
          الرئيسية ← تفتيش كفر سعد والعزب المجاورة
        </Link>
        <h1 className="text-2xl font-bold">{title}</h1>
        {error && (
          <p role="alert" className="lc-box">
            {error}
          </p>
        )}
        {children}
      </div>
    </SiteShell>
  );
}
export function Media({ id, alt }: { id: string; alt: string }) {
  return (
    <a href={media(id)} target="_blank" rel="noopener noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={media(id)} alt={alt} width={320} height={208} className="h-52 w-full rounded-xl object-contain" loading="lazy" decoding="async" />
    </a>
  );
}
export type PublicAdTile = Pick<LocalAd, "id" | "title" | "detail" | "phone" | "image" | "end" | "priority">;
export function Tile({ a, compact }: { a: PublicAdTile; compact?: boolean }) {
  return <AdTile priority={a.priority} image={a.image} id={a.id} title={a.title} detail={a.detail} phone={a.phone} end={a.end!.getTime()} compact={compact} />;
}
export function Id({ id }: { id: string }) {
  return <input name="id" type="hidden" value={id} />;
}
export { Upload } from "./client";
