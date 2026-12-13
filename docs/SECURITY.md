# Rocket security baseline (Phase 0–1)

## Authentication
- Phone number is the identity. Egyptian mobiles only (010/011/012/015), normalized to E.164.
- Passwords hashed with scrypt (N=2^15, r=8, p=3), unique salt, constant-time compare, Unicode-normalized.
- Signup requires an SMS/WhatsApp one-time code. Codes: 6 digits from a CSPRNG, stored only as HMAC hashes bound to phone + purpose, single use, expire (default 5 min), limited attempts (default 5, counted atomically), resend cooldown, per-phone and per-IP hourly caps.
- Login: identical error and identical timing for unknown phone / wrong password; per-IP and per-phone rate limits; account lock after repeated failures (default 5 failures → 15 min).
- Administrators additionally need an authenticator-app code (RFC 6238). The seed is encrypted at rest (AES-256-GCM); a used code cannot be replayed. Admins are created only by a command-line script, never through the public site.

## Sessions
- 256-bit random token in an httpOnly, SameSite=Lax cookie (`__Host-` prefixed and Secure in production). Only the SHA-256 hash is stored.
- New token on every login (no fixation). Logout deletes the session server-side. Suspending a user deletes all their sessions; a suspended or unverified account is rejected even with a valid cookie.
- Admin sessions are shorter (default 12 h).

## Authorization
- Roles: customer, merchant, driver, admin. Admin sub-permissions are rows in `AdminPermission`; the main administrator holds all.
- Every page uses `requireUser / requireRole / requirePermission` and every server action re-checks. Wrong role returns 404 so admin routes are not revealed. UI hiding is never relied on.
- Nobody can suspend the main administrator or themselves; only the main administrator can act on other admins. All status changes are written to the audit log with a mandatory reason.

## Web
- Per-request nonce CSP, HSTS, no framing, nosniff, strict referrer policy, restricted permissions.
- Forms use Next.js Server Actions (POST only, built-in origin check) plus SameSite cookies.
- All input validated with zod on the server. No `dangerouslySetInnerHTML`, no `eval` (enforced by ESLint).

## Data
- Money is integer piasters. Star ledger, order events and audit log are append-only (database triggers in `prisma/manual/001_constraints_and_triggers.sql`); star balance cannot be negative (CHECK constraint).
- Secrets live only in environment variables (`.env` is git-ignored).

## Known limits (tracked)
- Rate limiter is best-effort under heavy concurrency; OTP attempt limits are exact.
- zod 3 has a memory-use advisory (GHSA-mrhx-c7xc-m3w5) fixed only in zod 4. Exposure is small: API bodies are capped at 16 KB before parsing, server actions at 1 MB, and every array schema has a `.max()`. Planned: move to zod 4.
- An attacker who knows a victim's phone can trigger temporary lockout (standard trade-off); limits are admin-tunable.
- Real SMS/WhatsApp delivery arrives in Phase 9. Until then production cannot send codes (the console sender is refused in production by design).
- IP-based limits only work when `TRUST_PROXY=true` behind a proxy that overwrites `X-Forwarded-For`.
- `/privacy` is starter text and needs legal review before launch.

## 20-point checklist (December 2026 review)

| # | Item | Status |
|---|---|---|
| 01 | Secret keys | Only in Vercel environment variables. None in code or git history (checked). No secret has a `NEXT_PUBLIC_` name. |
| 02 | `.env` / `.git` | `.env*` git-ignored (only `.env.example` committed). Neither is deployed or served. |
| 03 | Rotate keys | See "Rotating keys" below. `DATA_ENCRYPTION_KEY_PREVIOUS` lets stored secrets survive a rotation. |
| 04 | 2FA | Mandatory authenticator code for every administrator, with single-use recovery codes. |
| 05 | Rate limits | Every sign-in, sign-up, code, reset, upload and write endpoint. Per-IP limits now work on Vercel (platform-set client IP). |
| 06 | Roles | `requireRole` / `requirePermission` on pages, re-checked in every service; admin sub-permissions. |
| 07 | IDOR | Every lookup by id is scoped to the owner (`userId`, `ownerId`, `merchantId`) in the query; someone else's record looks missing (404). |
| 08 | HTTPS + HSTS | HSTS 2 years with preload; `upgrade-insecure-requests`; apex redirects to www; production `*.vercel.app` alias redirects to the real domain. |
| 09 | CSP | Per-request nonce, `strict-dynamic`, no inline script or style without the nonce. |
| 10 | Framing | `frame-ancestors 'none'` and `X-Frame-Options: DENY`. |
| 11 | Headers | `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`; `X-Powered-By` removed. |
| 12 | Cookies | `__Host-` prefix, `HttpOnly`, `Secure`, `SameSite=Lax`; only a hash of the token is stored. |
| 13 | Updates | `npm audit`: fixed through overrides (PostCSS in Next, Prisma CLI's config loader). Remaining: zod 3 (see Known limits). |
| 14 | Unused | All dependencies used; three unused components removed. |
| 15 | Nulled | Every package resolves from registry.npmjs.org with an integrity hash; no copied/"nulled" themes or plugins. |
| 16 | Queries | Prisma only; the few raw queries are tagged templates (parameterised). No string-built SQL. |
| 17 | Uploads | Type decided from the file's bytes (JPEG/PNG/WebP), 5 MB cap, server-generated names, private storage, served with `sandbox` CSP. |
| 18 | Errors | Generic messages to users and API clients; details only in the server log. |
| 19 | Backups | Neon point-in-time restore, plus `.github/workflows/backup.yml`: weekly encrypted dump kept 30 days. |
| 20 | SPF / DKIM / DMARC | Resend domain verified (SPF + DKIM). Add the DMARC record at Namecheap: `_dmarc` TXT `v=DMARC1; p=quarantine; adkim=s; aspf=s`. |

## Production settings that must hold
- `APP_URL=https://www.rocket-go.online` (the address people use; upload origin checks compare against it).
- `PREVIEW_MODE` deleted. Then the server refuses to start unless real providers are set:
  `EMAIL_PROVIDER=resend` (+ `RESEND_API_KEY`, `EMAIL_FROM`), `CAPTCHA_PROVIDER=turnstile` (+ both Turnstile keys),
  and `OTP_PROVIDER=disabled` while there is no SMS gateway (sign-up and password reset go by email).

## Rotating keys
- **Resend / Turnstile / Anthropic / database password**: create the new key at the provider, replace it in Vercel, redeploy, then delete the old key at the provider.
- **SESSION_SECRET**: only hashes short-lived codes and admin recovery codes. After changing it, codes sent in the last few minutes stop working and admins generate new recovery codes. Sign-ins are unaffected.
- **Sign everyone out**: delete all rows from `Session`.
- **DATA_ENCRYPTION_KEY** (encrypts admin 2FA seeds and the push key):
  1. put the current value in `DATA_ENCRYPTION_KEY_PREVIOUS`, set a new `DATA_ENCRYPTION_KEY` (`openssl rand -base64 32`), redeploy;
  2. run `npm run secrets:reencrypt` with both values;
  3. when it prints `failed=0`, delete `DATA_ENCRYPTION_KEY_PREVIOUS` and redeploy.
