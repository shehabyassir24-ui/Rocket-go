import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { IBM_Plex_Sans_Arabic, Inter } from "next/font/google";
import { ScrollReveal } from "@/components/motion/scroll-reveal";
import { RegisterServiceWorker } from "@/components/pwa/register-sw";
import { ToastProvider } from "@/components/ui/toast";
import { CartProvider } from "@/features/cart/cart-provider";
import "./globals.css";

const arabic = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-arabic", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Rocket", template: "%s | Rocket" },
  description: "Rocket: اطلب من مطاعم ومحلات منطقتك في سلة واحدة، وتابع كل طلب حتى يصل لباب بيتك.",
  applicationName: "Rocket",
  appleWebApp: { capable: true, title: "Rocket", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  icons: { apple: "/icons/apple-touch-icon.png" },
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
        </ToastProvider>
        <ScrollReveal />
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
