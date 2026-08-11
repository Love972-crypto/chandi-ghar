# Chandi Ghar

A mobile-first silver-jewellery storefront and secure owner dashboard for Chandi Ghar, Chandigarh.

## Included

- Interactive editorial storefront with original jewellery imagery
- Rings, bangles, kadas, chains, panjeba and silver sets
- Product pages with transparent price breakup and native sharing
- Configurable ₹1,000–₹10,000 kitty plan
- Owner dashboard for business details, categories, products, prices and enquiries
- Durable Turso/libSQL data, request deduplication and rate limits
- Verified product-image uploads through Vercel Blob
- Password-protected owner sessions with an email allowlist

## Local development

```bash
npm install
npm run dev
```

Without Turso credentials, local development uses the ignored `.data/chandi-ghar.db` database and `.data/media` folder. Set `LOCAL_ADMIN=true` in an ignored `.env.local` file to enable the owner dashboard with `npm run dev`; that command binds only to `127.0.0.1`.

To preview the storefront from a phone on the same Wi-Fi, run `npm run dev:lan`. The LAN listener always disables the passwordless admin bypass, so `/admin` still requires configured owner credentials.

Copy the variable names from `.env.example`. Never commit real secrets.

## Vercel setup

1. Import the repository into Vercel or deploy the local folder with Vercel CLI.
2. Connect a Turso database and provide `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
3. Connect a public Vercel Blob store. New stores use Vercel's automatic OIDC credentials; legacy stores can still provide `BLOB_READ_WRITE_TOKEN`.
4. Run `npm run auth:secrets`, save the generated owner password securely, and add its `ADMIN_PASSWORD_HASH` and `AUTH_SECRET` values to Vercel.
5. Set `ADMIN_EMAILS` to the owner email address. Do not enable `LOCAL_ADMIN` in production.

The first successful request initializes and seeds an empty database with the curated Chandi Ghar catalogue.

## Validation

```bash
npm run lint
npx tsc --noEmit --incremental false
npm test
```

`npm test` builds the production app, starts it locally, verifies the storefront and product page, authenticates an owner session, and checks the enquiry workflow.
