/** Rocket's apex domain redirects to www. Keep links and the single allowed API
 * origin in sync while the production project still has its original Vercel URL.
 * Never infer a trusted origin from request headers. */
export function siteUrl(configured: string, environment = process.env.VERCEL_ENV): string {
  const base = configured.replace(/\/$/, "");
  if (environment === "production" && (base === "https://rocket-go-nu.vercel.app" || base === "https://rocket-go.online")) {
    return "https://www.rocket-go.online";
  }
  return base;
}
