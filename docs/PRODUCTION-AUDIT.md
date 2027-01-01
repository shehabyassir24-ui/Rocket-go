# Rocket Go — production readiness and acceptance

**Scope:** the repository's production build, security boundaries, database integrity, payments, application health, and mobile/performance. All stress tests and destructive tests run against a disposable loopback PostgreSQL database, never live user accounts. No real payment, OTP, AI request or WhatsApp message is sent by the automated suite.

## Evidence required before merge

| Gate | What the automation checks |
|---|---|
| CI | TypeScript, ESLint, unit tests, PostgreSQL integration tests, schema/migration consistency, production build, dependency audit. |
| Browser QA | Guest/customer/merchant/driver/admin journeys, private media and role isolation, payment/80:20 collection reconciliation, scheduler authentication, production cookie flags, route and layout checks. |
| Operations | Health, fresh CSP nonce, HSTS, security headers and immutable brand assets. |
| Load | Four bounded stages (10, 50, 100, 200 concurrent HTTP requests) against the isolated production build. Reports p50/p95/p99 and error counts; no inference about hosted throughput from a CI machine. Twenty racing order submissions compete for eight units in a PostgreSQL test. In the initial audit, this exposed a pool wait timeout. Settings reads during checkout and delivery now use the existing transaction connection without polluting the shared cache; checkout contention is bounded and returns a retryable 503 with the same idempotency key. |
| Mobile | Android Chromium (Pixel 7 profile) and iPhone WebKit (iPhone 13 profile), responsive public routes and product modal. Emulators are not real phones. |
| Lighthouse | Local production build, mobile and desktop reports including LCP, FCP, TBT, CLS, network bytes and category scores. They do not measure the public CDN, real users, or actual cellular networks. |
| Backup | Dump, AES-256 GPG encrypt, reject a wrong password, restore to a fresh test database, compare every public table's row count and fingerprint, including binary uploads. Uploads only aggregate synthetic results. |

Results are in the Launch QA artifacts for each PR; they must be inspected together with CI. A successful route/control inventory is not evidence that every control or every branch was clicked.

## Owner handoff: do before accepting real orders

1. **WhatsApp:** connect the existing Kapso/Meta sender, obtain approval for Arabic utility template with the correct dynamic merchant portal button, set `WHATSAPP_PROVIDER`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE`, and the chosen provider credential in Vercel. Merchant opt-in must be from the verified account phone. Use a consenting test merchant; verify receipt on a handset, opt-out, retry/failure, and no duplicate alert. API acceptance is not proof of delivery.
2. **OTP and email:** configure a compatible HTTPS SMS adapter (`OTP_PROVIDER=http`, `SMS_API_URL`, `SMS_API_TOKEN`, sender name) if phone OTP is used. The generic JSON bearer contract may require a provider-specific adapter. For email, set `EMAIL_PROVIDER=resend`, verified sending domain, `RESEND_API_KEY`, `EMAIL_FROM`. Test signup/reset, expiry and reuse with your own test phone and email. Keep console providers off in production. Do not send secrets in chat.
3. **Free-first image generation:** use the owner's Cloudflare Workers AI account, limit usage to the free allowance, enable `ROCKET_IMAGE_PROVIDER=cloudflare`, account ID and scoped token. Generate one consented test image, verify crop, preview, AI disclosure, save/reload, quota refusal. No paid fallback is automatic. External account terms, quota and billing must be checked by the owner.
4. **Production backup:** public-repository artifacts are not an acceptable location for production data. Use a private backup repository (copy only `.github/workflows/backup.yml`) or provider-managed private backups. Set `BACKUP_DATABASE_URL` to the direct TLS connection and `BACKUP_PASSPHRASE` to at least 32 random characters; store the passphrase separately in a password manager. Run a manual backup there, check the encrypted archive and retention, schedule daily runs. Keep the data encryption key and any external object storage recovery plan separately. Database backup covers database-backed uploads, not R2/local objects. Rehearse restoring production data privately to a new isolated database; never overwrite live data. Until this is done, production backup status is **not verified**.
5. **Maintenance:** set a random 32+ character `CRON_SECRET` in Vercel and the identical value as repository secret `ROCKET_CRON_SECRET`, then configure the repository variable `ROCKET_SCHEDULER_ENABLED=true`. Do not enable if there is already an external scheduler until duplicate scheduling is reviewed. The workflow runs every 20 minutes (GitHub may delay/skip schedules). It validates all jobs' results, and reports rather than silently ignoring failure. After configuring, manually run once and check logs; no secret is echoed.
6. **Monitoring:** production monitor performs small, read-only HTTPS probes once an hour to the fixed live domain. Failed checks fail the job, review Vercel logs and GitHub Actions notifications. Enable failure notifications/account email; for minute-level uptime or SMS/push alerts, connect an owner-approved uptime provider. Independently confirm the public site and database settings, including storage/backups, on the host. No claim of SLA.
7. **Finance:** reconcile a real, owner-authorized test transfer and delivery cash receipt against the merchant/provider bank record (never fabricate payment confirmation). Confirm driver split configuration, permissions, refunds and settlements. No actual money is transferred by the test suite.
8. **Physical devices:** use low-end Android and iPhone/Safari on Wi-Fi and cellular; test signup, install to home screen, barcode camera, location, chat, checkout, notifications and accessibility. Test touch, keyboard, reduced motion, dark mode, and slow connection.
9. **Live performance:** run PageSpeed Insights against the canonical public site on mobile/desktop after deploy; track LCP/CLS/INP field data only when enough real measurements exist. CI Lighthouse and the isolated load test are reproducible baselines, not an SLA or capacity guarantee.

## Launch decision

- Begin a limited pilot only after delivery, auth, backup and cash-reconciliation owner acceptance. Do not treat missing provider credentials as a pass.
- Monitor the first week; investigate every failed payment/notification, error-rate spike, and failed backup. Record incidents, correct before widening the rollout.
- Keep migration and backup history, access restricted by role and credential rotation. Verify backup integrity and restore time regularly.
