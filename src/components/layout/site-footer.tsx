import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Wordmark } from "@/components/brand/wordmark";

type FooterLink = { href: string; label: string };

const COLUMNS: { title: string; links: (signedIn: boolean) => FooterLink[] }[] = [
  {
    title: "Rocket",
    links: () => [
      { href: "/explore", label: "الأنشطة والمنتجات" },
      { href: "/offers", label: "العروض" },
      { href: "/settings", label: "الإعدادات" },
    ],
  },
  {
    title: "انضم إلينا",
    links: () => [
      { href: "/for-merchants", label: "لأصحاب المحلات: بيع من غير عمولة" },
      { href: "/register?role=merchant", label: "سجّل نشاطك كتاجر" },
      { href: "/wanted", label: "قائمة المطلوب: الناس بتدوّر على إيه" },
      { href: "/register?role=driver", label: "اشتغل معانا كسائق" },
    ],
  },
  {
    title: "المساعدة",
    links: () => [{ href: "/legal/support", label: "الدعم والتواصل معنا" }],
  },
  {
    title: "حسابي",
    links: (signedIn) => (signedIn ? [{ href: "/settings/account", label: "بياناتي" }] : []),
  },
  {
    title: "قانوني",
    links: () => [
      { href: "/legal/terms", label: "الشروط والأحكام" },
      { href: "/legal/privacy", label: "سياسة الخصوصية" },
      { href: "/legal/cancellation", label: "سياسة الإلغاء" },
      { href: "/legal/refund", label: "سياسة الاسترجاع" },
    ],
  },
];

/** Site footer: brand, grouped links, copyright. Shown on every public page; on phones it leaves room for the bottom tab bar. */
export function SiteFooter({ signedIn }: { signedIn: boolean }) {
  return (
    <footer className="relative mt-10 overflow-hidden bg-navy-900 pb-20 text-white lg:pb-0">
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-accent via-accent-hover to-accent-deep" />
      <div className="mx-auto grid w-full max-w-page gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1.2fr_2fr]">
        <div className="flex flex-col gap-4">
          <span className="flex items-center gap-3">
            <Logo size={48} />
            <Wordmark tagline className="text-3xl" />
          </span>
          <p className="max-w-sm text-sm leading-relaxed text-silver">
            كل اللي تحتاجه.. نوصّلهولك. منصة واحدة تجمع العميل والتاجر والسائق: اطلب من أكثر من نشاط في سلة واحدة، وتابع كل طلب حتى يصلك.
          </p>
        </div>
        <nav aria-label="روابط التذييل" className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
          {COLUMNS.filter((c) => c.links(signedIn).length > 0).map((c) => (
            <div key={c.title} className="flex flex-col gap-3">
              <h2 className="text-sm font-bold text-white">{c.title}</h2>
              <ul className="flex flex-col gap-2 text-sm text-silver">
                {c.links(signedIn).map((l) => (
                  <li key={l.label}>
                    <Link prefetch={false} href={l.href} className="transition-colors hover:text-accent">{l.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto w-full max-w-page px-4 py-4 text-xs text-silver/80 sm:px-6">© 2026 Rocket · Deliver Everything. جميع الحقوق محفوظة.</p>
      </div>
    </footer>
  );
}
