# Rocket Intelligence & operational performance

## Public assistant
The button loads its panel only when opened. The same-origin POST endpoint validates question length and limits requests by trusted client IP. It has no access to personal orders, customer addresses, or private merchant reports. It answers from the maintained site guide, live public catalog, current delivery zone rates, local ad config and membership plans. Unsupported questions receive a clarification, not fabricated facts. The user can follow internal source links.

Optional model-assisted topic selection: configure **server-only** `ANTHROPIC_API_KEY` and `ROCKET_AI_MODEL` in the deployment's environment. Select a supported model ID in the provider console, preferably a fast lightweight model. It receives the question and last question only; the user is warned not to type personal data or codes. The model can return only allowlisted topic IDs; facts, calculations and links are assembled server-side. Paid classification calls are capped at 100 per rolling 24 hours across instances, with a 4.5-second request timeout and no retries. If the model is not configured, returns invalid output, reaches quota or is unavailable, built-in matching remains active. No paid model has been activated or billed by this code change alone.

Merchant assistant remains scoped to the authenticated shop and provides aggregates, not customer identifiers. Its answer labels distinguish a provider answer from built-in analysis. Validate vendor model availability and budget before enabling it.

## Merchant decision lab
Merchant > مركز العمليات > مختبر القرارات:
- Contribution margin, break-even monthly orders and scenario profit, using merchant-entered costs and the current merchant per-order fee as an editable starting point.
- EOQ and reorder point with manual demand, order/holding costs, lead time, safety stock and current stock.
- Capacity planning with target utilisation and one independent preparer per order.

Values are estimates, not an automated accounting ledger, forecast guarantee, inventory write, or price change. The historical dashboard reports only the merchant's own rows. Large windows with more than 5,000 records are explicitly marked as partial. The on-time indicator compares current estimated time, not a historically frozen delivery promise.

## Performance and deployment
- Reuse the Prisma client on warm instances. No cross-user caching.
- Homepage reads only four active offer summaries (no offer-product joins), ratings for featured shops, and only published-ad display fields.
- Merchant home uses a grouped count instead of loading the catalog and a full 30-day operations report. Dashboard report is opened separately.
- Delivery zone listings use a batched read of active zones and newest effective prices; checkout's authoritative price validation is unchanged.
- Additive indexes on Order(merchantId,createdAt), OrderItem(orderId), ShopReview(merchantId,createdAt), RateLimitHit(createdAt). Run migration before production traffic; check migration drift in disposable PostgreSQL. There are no dropped columns or data writes from this migration.
- /api/health now checks table availability with one query, exposing aggregate db duration in Server-Timing.

Do not cache cookie-authenticated HTML or remove the CSP nonce to chase a synthetic speed target. Observed production response header showed a Frankfurt edge and an iad1 (US East) compute region. Inspect the actual PostgreSQL region in the hosting dashboard before changing Vercel function region; co-locate compute and database where possible, with migration/backups if needed. Do not guess a new region or copy secrets. Track cold and warm TTFB, TLS/network time, db timing, and mobile first contentful paint separately. Under one second is a target, not a guarantee.
