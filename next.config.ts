import type { NextConfig } from "next";

// Static security headers. The Content-Security-Policy is set per request
// in src/middleware.ts because it carries a fresh nonce.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), payment=(), geolocation=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Keep metadata standards-compliant in the initial head for all clients and link previews.
  // Only shop/legal routes generate metadata from the database; other pages are static.
  htmlLimitedBots: /.*/,
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  reactStrictMode: true,
  // The tasbeeh pages were removed; old links and installed shortcuts land on the home page instead of a 404.
  async redirects() {
    return [
      { source: "/tasbeeh", destination: "/", permanent: true },
      { source: "/account/tasbeeh", destination: "/account", permanent: true },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/brand/cache/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/icons/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/merchant/products/bulk", headers: [{ key: "Permissions-Policy", value: "camera=(self), microphone=(), payment=(), geolocation=(self)" }] },
      // The service worker must always be revalidated so updates ship safely.
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
