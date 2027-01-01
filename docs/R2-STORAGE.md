# Rocket Go private object storage: Cloudflare R2

## Owner setup (no payment/credential data in chat, GitHub, or client code)

1. In [Cloudflare Dashboard](https://dash.cloudflare.com/), open **Storage & databases → R2 → Overview**. Review the Standard storage free allowance, current pricing, billing and any overage terms before enabling R2. R2 is not an unlimited free service. See [official pricing](https://developers.cloudflare.com/r2/pricing/).
2. Create a **Standard** bucket named `rocket-private` (or choose a unique name). Keep public access, r2.dev URL and custom domains disabled. Do not add a bucket-wide expiration rule. Do not share the bucket with other applications.
3. Create an S3-compatible R2 API token scoped to this bucket with Object Read & Write. Save the access key ID, secret access key and account ID in a password manager.
4. In the Rocket Vercel project's server-only environment variables (Production), enter `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`. Do not prefix them with `NEXT_PUBLIC_`. Keep the current `STORAGE_PROVIDER` during initial checks. Preview/test must use separate credentials, buckets and databases.
5. Check the actual production storage provider. This runbook migrates `StoredFile` PostgreSQL rows only; an existing persistent local filesystem requires a separate inventory/copy. Never assume a zero-row database report proves local files do not exist.

## Private preflight and migration

From a trusted private operator workstation, check out this release and install dependencies. Use a mode-0600, untracked local `.env` containing the four R2 settings and the correct database connection (direct TLS connection for operational scripts). Confirm the database and bucket identities. Do not paste secrets into a shell command or public logs. Do not commit the file.

Commands (the default command is read-only):

```sh
npm run storage:migrate -- report
npm run storage:migrate -- probe
npm run storage:migrate -- copy
npm run storage:migrate -- verify
```

- `report` reports database/StoredFile disk usage, row count and total file payload bytes (not total R2 usage).
- `probe` creates, reads and deletes a unique small non-user test object using the actual R2 API; no database access.
- `copy` scans immutable legacy records in bounded batches, writes only missing objects, compares the full SHA-256 and length after readback, never deletes database rows, and halts on conflicts or provider errors. Safe to restart. Existing keys and original evidence bytes are preserved.
- `verify` checks all remaining DB objects against R2 without writing or deleting. A zero-row result alone does not prove old links resolve.

Ensure a private encrypted database backup and independently recoverable R2 backup are available; rehearse restore and check application media. Backups of PostgreSQL alone cease to cover future R2 uploads. Do not store production data in a public repository/workflow artifact.

## Cutover

Set `STORAGE_PROVIDER=r2` and `R2_LEGACY_DATABASE_READS=true` on production **only after** the connectivity probe succeeds and the tested transition code is live. Redeploy. Every new upload is written exclusively to R2. The app reads R2 first; on missing objects only, legacy DB storage is consulted. Network/auth failures are surfaced, not masked or redirected into PostgreSQL. Check public approved product/shop images and private owner/customer receipts using authorized test accounts. Confirm new uploads appear in the private bucket but not StoredFile. Never enable a public bucket to resolve a 403.

Run `copy` and `verify` again after all prior database-writing deployments/instances and requests have drained. Ensure remaining database rows are fully verified and test old images and receipts with the fallback disabled in an isolated preview environment before changing production. The application may roll back to a release that still supports R2, but do **not** switch back to database-only after accepting R2-only uploads: new objects would be missing. A reverse migration would be required.

## Optional database space reclaim (not automatic)

After backup/restore, trusted operator sign-off, completed verified cutover, and confirmed no older deployments still rely on DB bytes, set local `STORAGE_PROVIDER=r2` and run:

```sh
npm run storage:migrate -- verify
npm run storage:migrate -- prune --confirmed-backup-and-r2-cutover
npm run storage:migrate -- report
```

Prune verifies the whole set first, then verifies each remote object's SHA-256 and length again before conditionally deleting the exact legacy row. It does not delete receipt records, user data, orders or R2 objects. A failure stops the command, and remaining rows are safe to retry. Pruning cannot be undone without a backup. Retain a secure, tested backup and avoid concurrent maintenance or bucket deletions during migration. This command does **not** run in CI, on deployment or cron.

After confirming remaining database rows are zero and all media works, set `R2_LEGACY_DATABASE_READS=false` and redeploy. PostgreSQL reuses freed pages; the allocated disk/TOAST size or provider billing may not decrease immediately. Review the provider's supported maintenance window and compaction procedure; don't run a blocking VACUUM FULL on live traffic indiscriminately.

## Ongoing operation

- Track actual R2 bytes, Class A/B operations and database utilization in provider dashboards; set billing notifications where available and review at 70%, 85%, 95% of the chosen budget. Free allowance is not a guaranteed hard spend limit.
- Existing catalog server limits and WebP compression remain enforced. Images are delivered through existing authorization and cache controls. Bulk spreadsheet/PDF extraction does not persist the source document.
- Video upload, merchant-specific total-byte quotas, a persistent usage dashboard and reference-aware orphan collection are separate features. Do not add general video uploads until bounded direct uploads, content validation and quotas are in place. Do not delete old immutable images or financial receipts on age alone.
- Revoke/rotate credentials via the provider with a controlled redeploy, never publish the bucket, and independently back up and test restore of object storage.
