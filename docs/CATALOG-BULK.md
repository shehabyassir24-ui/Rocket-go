# Merchant catalog: bulk import, barcodes and inventory

Open **Merchant → Products → Import / bulk edit** at `/merchant/products/bulk`. Access is limited to an active merchant whose shop is approved.

## Spreadsheet import

- Download the CSV template, or use an existing Excel `.xlsx` (first worksheet), UTF-8 CSV or TSV. Header names may be Arabic or English; required headers are product name and price in EGP. Maximum 1,000 rows and 3 MiB per import. Legacy `.xls`: save as `.xlsx` first.
- Optional description, category/categoryId, barcode, stock/quantity and available. Preserve barcode zeroes by formatting the Excel column as text. Choose unmapped categories and fill missing prices before saving. Imported rows are only drafts until confirmed.
- Export the existing catalog to CSV to update it in Excel. Keep the id and version columns intact. Existing rows are updated by ID only, not by ambiguous name matching; stale versions fail. A repeated new import with a matching active name/category or barcode is rejected. Rows with no ID are new records.
- Search/filter, select all results across pages, apply a percent price change or fixed price, quantity, category or availability. All changes remain drafts until confirmed. The catalog editor and the import editor save separately.
- The server validates and atomically saves up to 1,000 rows, scopes writes to the authenticated shop, rejects duplicates and logs a batch audit event. No changes are applied if any row is invalid or conflicts with the database.

## Barcode

Camera scanning is performed locally with ZXing; no camera footage is uploaded. An ordinary USB/Bluetooth keyboard-wedge barcode reader or manual entry works too. Camera permission is permitted only on the bulk page, requires HTTPS (localhost for development), and is stopped after a scan or on close. A full navigation to the page applies its permission policy.

Existing own products are found for editing. A barcode registered in an active published Rocket catalog may supply a product name only; no other shop's inventory or prices are shared. Unknown codes need manual details the first time. No universal external barcode database is assumed.

## Image / PDF extraction

The feature reuses the existing optional Anthropic integration. Configure a server-side `ANTHROPIC_API_KEY` and a supported vision/PDF model in `ROCKET_CATALOG_AI_MODEL` (or the existing `ROCKET_AI_MODEL`). The UI shows a clear disabled state without credentials. Secrets must never be browser-visible. Check actual provider availability and billing before enabling.

With explicit consent, the merchant can send a JPG, PNG, WebP or PDF price list (3 MiB maximum), up to 200 extracted rows per file. The model returns draft fields, never commits anything; unknown values are blank. The merchant must verify against the original. The app limits to 10 calls per shop/day and 50 globally. Files are not persisted by this endpoint. Do not upload personal or confidential information. The provider's own retention and usage terms apply.

## Stock

Null stock means legacy/manual stock management and does not change ordering behavior. Zero means sold out regardless of the availability switch. A positive quantity is units available for sale excluding reserved orders. Checkout locks product rows and decrements tracked stock in the same transaction as order creation. Cancellation or rejection restores the previously reserved quantity once; pre-migration/untracked orders never invent stock. Merchant bulk edits use optimistic versions, preventing silent overwrites of concurrent reservations. The merchant is responsible for accurately counting available physical inventory and cancelling abandoned orders. Current and past order price snapshots remain unchanged.

Public menus paginate 60 products per page and product-detail URLs query the requested product directly. The original catalog stays intact on migration: both stock and barcode are initially null.
