import Link from "next/link";
import { Swoosh } from "@/components/brand/art";
import { StaticScooter, StaticSkyline } from "@/components/brand/static-art";
import { Logo } from "@/components/brand/logo";
import { Wordmark } from "@/components/brand/wordmark";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Icon } from "@/components/ui/icon";

const POINTS = ["اطلب من أكثر من نشاط في سلة واحدة", "تابع كل طلب لحظة بلحظة", "ادفع بفودافون كاش أو إنستا باي"];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="rocket-hero relative hidden flex-col justify-between overflow-hidden bg-navy-900 p-10 text-white lg:flex">
        <StaticSkyline className="pointer-events-none absolute inset-x-0 bottom-0 h-40 w-full" />
        <Link href="/" className="relative flex items-center gap-3">
          <Logo size={48} priority />
          <Wordmark tagline className="text-3xl" />
        </Link>
        <div className="relative flex flex-col gap-6">
          <StaticScooter className="w-full max-w-md self-center drop-shadow-2xl" />
          <h2 className="text-4xl font-bold leading-tight">
            كل اللي تحتاجه..
            <span className="relative mt-1 block w-fit text-accent">نوصّلهولك!<Swoosh className="absolute -bottom-4 inset-x-0" /></span>
          </h2>
          <ul className="mt-2 flex flex-col gap-2.5 text-silver">
            {POINTS.map((t) => (
              <li key={t} className="flex items-center gap-2.5"><span className="flex size-6 items-center justify-center rounded-full bg-accent/15 text-accent"><Icon name="check" className="size-3.5" /></span>{t}</li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-silver-dim">© Rocket · Deliver Everything</p>
      </aside>
      <main className="dot-grid relative mx-auto flex w-full flex-col justify-center gap-6 px-5 py-10">
        <ThemeToggle className="absolute end-4 top-4 text-ink hover:bg-canvas" />
        <div className="mx-auto flex w-full max-w-md flex-col gap-6">
          <Link href="/" className="flex flex-col items-center gap-3 lg:hidden">
            <Logo size={64} priority />
            <Wordmark tagline className="text-3xl text-ink" />
          </Link>
          {children}
          <Link href="/" className="inline-flex items-center justify-center gap-1.5 text-center text-sm font-semibold text-ink-muted hover:text-ink"><Icon name="chevronRight" className="size-4" />العودة إلى المتجر</Link>
        </div>
      </main>
    </div>
  );
}
