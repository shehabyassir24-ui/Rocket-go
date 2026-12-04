import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Rocket",
    short_name: "Rocket",
    description: "Rocket · Deliver Everything: كل اللي تحتاجه من محلات منطقتك، نوصّلهولك.",
    lang: "ar",
    dir: "rtl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0B0B0C",
    theme_color: "#0B0B0C",
    categories: ["food", "shopping", "lifestyle"],
    prefer_related_applications: false,
    icons: [
      { src: "/brand/rocket-mark.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Phone screenshots give Android its richer install sheet ("Install app" with a preview).
    screenshots: [
      { src: "/screenshots/home.png", sizes: "1080x2340", type: "image/png", form_factor: "narrow", label: "الصفحة الرئيسية" },
      { src: "/screenshots/explore.png", sizes: "1080x2340", type: "image/png", form_factor: "narrow", label: "المحلات والمنتجات" },
    ],
    // Long-press the app icon for these.
    shortcuts: [
      { name: "البحث", short_name: "بحث", url: "/search", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "السلة", short_name: "السلة", url: "/cart", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "العروض", short_name: "العروض", url: "/offers", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
