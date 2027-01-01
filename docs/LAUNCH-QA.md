# Launch QA / اختبار ما قبل الإطلاق

The **Launch QA - real browser** workflow runs on PRs and can be manually dispatched. It builds the production application, uses a disposable PostgreSQL database on loopback, serves HTTPS locally, and runs Chromium (mobile and desktop viewports).

- Seven synthetic accounts: customer, unrelated customer, approved merchant, repair merchant, pending merchant, driver and super-admin (with TOTP).
- Merchant onboarding and default 24/7 hours, Friday closure and administrator approval.
- Product creation, compressed WebP preview/save, image ownership, absent AI provider, CSV import, bulk stock/price workflow, export, barcode lookup.
- Customer shopping, cart, checkout, synthetic transfer receipt, merchant approval/preparation, driver handoff and review.
- Repair intake, quotation, customer approval, work, report, return delivery; standalone courier quotation, approval, assignment and handoff; wanted requests and offers.
- Role boundaries, anonymous redirect, route inventory and visible control inventory for all pages reachable with fixtures, horizontal overflow, browser exceptions and server errors.

Every executed scenario has an assertion and the JSON report records its separate result. Screenshots and report are uploaded to the workflow artifacts for seven days. Route/control inventory is not evidence that every button was clicked or that every conditional branch is correct. Missing fixtures are explicitly recorded. The browser blocks external requests, and no real recipient, payment service or AI credentials are configured. No production data is used. A green run is necessary but not sufficient for release: actual WhatsApp/email/OTP delivery, Cloudflare image generation using a genuine free account, real payment receipt reconciliation, camera/location permissions and accessibility on physical devices still require supervised acceptance testing.

Do not point the seed script or browser runner at a shared or live database; both refuse non-loopback URLs and database names not ending in `_e2e_test`. The seed additionally requires an empty user table. QA credentials are generated per run and never stored in the repository.

Expanded audit: independently verifies production cookies, scheduler authorization, 80/20 delivery reconciliation, strict security headers, Android/WebKit profiles, bounded isolated load (up to 200 concurrent HTTP requests), mobile/desktop Lighthouse, and a full encrypted backup restore of the synthetic fixtures. See [PRODUCTION-AUDIT.md](PRODUCTION-AUDIT.md) for the release gate and owner acceptance steps.
