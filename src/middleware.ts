import { siteUrl } from "@/lib/site-url";
import { NextResponse, type NextRequest } from "next/server";
import { buildCsp } from "@/lib/security/csp";

/**
 * The live site has one address. A production deployment reached through its *.vercel.app alias is sent to APP_URL,
 * so sign-in cookies, upload origin checks and links all agree on a single origin. Preview deployments are left alone.
 */
function canonicalRedirect(request: NextRequest): NextResponse | null {
  if (process.env.VERCEL_ENV !== "production" || !process.env.APP_URL) return null;
  if (request.nextUrl.pathname.startsWith("/api/internal/")) return null; // scheduled jobs carry a bearer token; never bounce them
  let canonical: URL;
  try {
    canonical = new URL(siteUrl(process.env.APP_URL));
  } catch {
    return null;
  }
  const host = (request.headers.get("host") ?? "").toLowerCase();
  if (!host.endsWith(".vercel.app") || canonical.hostname.endsWith(".vercel.app") || host === canonical.host) return null;
  const target = new URL(request.nextUrl.pathname + request.nextUrl.search, canonical.origin);
  return NextResponse.redirect(target, 308);
}

export function middleware(request: NextRequest) {
  const redirect = canonicalRedirect(request);
  if (redirect) return redirect;

  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp({ nonce, isDev: process.env.NODE_ENV !== "production" });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  requestHeaders.set("x-pathname", request.nextUrl.pathname + request.nextUrl.search); // for "back to this page after login"

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|sw.js|brand/cache/|icons/).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
