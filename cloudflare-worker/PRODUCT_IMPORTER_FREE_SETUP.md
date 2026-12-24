# Free URL Product Importer — Cloudflare

This implementation replaces the paid Cloud Functions + Cloud Tasks + Cloud Run + Firebase Storage path for the MVP.

## Free resources provisioned
- Cloudflare D1 database: `msc-product-importer` (APAC)
- Cloudflare Queue: `msc-product-importer` (24-hour retention)
- Worker name: `msc-product-importer`
- D1 tables: `import_jobs`, `import_drafts`, `published_sources`

D1 stores private cost price, source price/currency and field evidence. The public Firestore product document receives only customer-facing catalogue fields.

## Deploy
From the `cloudflare-worker/` directory, deploy with:
```sh
npx wrangler deploy --config product-importer.wrangler.toml
```
The config binds the existing D1 database and Queue. Queue consumer settings are declared in the config.

The Admin Panel calls:
`https://msc-product-importer.fahimpekua87.workers.dev`

## Security
- Firebase ID token signature is verified against Google's Secure Token JWKS.
- Token audience/issuer/expiry and `admin == true` custom claim are mandatory.
- Only HTTPS pages on `oraimoshop.com` and `www.oraimoshop.com` are accepted.
- Redirects are rejected; private IP literals and local hostnames are rejected.
- 403, 429 and CAPTCHA/challenge pages are not bypassed.
- D1 job/draft queries are scoped to the authenticated admin UID.
- Firestore publish uses the same Firebase ID token and existing Firestore Security Rules.
- Firestore publish uses create-only preconditions; existing product documents are never overwritten.
- Cost price and source evidence remain private in D1.

## MVP limits
- Direct HTML, JSON-LD, OpenGraph and metadata extraction only. No Playwright/browser-rendering fallback on the free route.
- Only the allowlisted Oraimo host is enabled.
- The source image URL is displayed as a reference only. Admin must upload the image to Cloudinary and enter its verified HTTPS URL before publishing.
- No automatic translation; Bangla title and description must be reviewed/entered by Admin.
- Firestore and Android app are not changed by the URL fetch step. A Product is written only after explicit Admin Publish.
- The free tier has request/CPU/queue/database quotas. If a quota is reached, stop/retry later; do not switch to paid services.

## Local tests
```sh
node --check product-importer-worker.js
node --test product-importer-worker.test.mjs
```
