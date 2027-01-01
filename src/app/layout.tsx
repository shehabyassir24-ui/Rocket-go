import { siteUrl } from "@/lib/site-url";
import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { NavigationMotion } from "@/components/motion/navigation-motion";
import { cookies } from "next/headers";
import { IBM_Plex_Sans_Arabic, Inter } from "next/font/google";
import { ScrollReveal } from "@/components/motion/scroll-reveal";
import { RegisterServiceWorker } from "@/components/pwa/register-sw";
import { FaqAssistant } from "@/components/rocket/faq-assistant";
import { ToastProvider } from "@/components/ui/toast";
import { CartProvider } from "@/features/cart/cart-provider";
import "./globals.css";
import "@/features/intro/intro.css";

const arabic = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "500", "600", "700"], variable: "--font-arabic", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", preload: false });

export const metadata: Metadata = {
  title: { default: "Rocket", template: "%s | Rocket" },
  description: "اطلب من مطاعم ومحلات وصيدليات منطقتك في طلب واحد، وتابع طلبك لحظة بلحظة لحد باب بيتك. Rocket: كل اللي تحتاجه.. نوصّلهولك!",
  applicationName: "Rocket",
  // Absolute URLs for link previews (WhatsApp, Facebook, search results) come from the deployed address.
  metadataBase: process.env.APP_URL ? new URL(siteUrl(process.env.APP_URL)) : undefined,
  openGraph: { siteName: "Rocket", locale: "ar_EG", type: "website", images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "Rocket" }] },
  appleWebApp: { capable: true, title: "Rocket", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  // favicon.ico and icon.svg in src/app are picked up automatically; the PNGs are for search engines (multiples of 48px).
  icons: {
    icon: [
      { url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/favicon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0B0B0C",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Saved light/dark choice (see ThemeToggle). No cookie: the system setting decides through CSS.
  const saved = (await cookies()).get("theme")?.value;
  const theme = saved === "dark" || saved === "light" ? saved : "";
  return (
    <html lang="ar" dir="rtl" className={`${arabic.variable} ${inter.variable} ${theme}`}>
      <body>
        <ToastProvider>
          <CartProvider>{children}</CartProvider>
          <FaqAssistant />
        </ToastProvider>
        <Suspense fallback={null}><NavigationMotion /></Suspense>
        <ScrollReveal />
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
