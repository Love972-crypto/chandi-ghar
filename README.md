# Chandi Ghar

A mobile-first React storefront and owner dashboard for Chandi Ghar, a Chandigarh silver-jewellery brand.

## What is included

- Interactive editorial storefront with original generated jewellery imagery
- Rings, bangles, kadas, chains, panjeba and silver sets
- Product pages with transparent price breakup and native sharing
- Configurable ₹1,000–₹10,000, 10-month kitty enquiry flow
- Allowlisted owner dashboard protected by ChatGPT sign-in
- Editable business details, hours, categories, products, pricing and enquiry inbox
- Cloudflare D1 persistence, abuse controls and verified R2 image uploads through Sites

## Local development

```bash
npm install
npm run dev
```

Local development uses the ignored `.env.local` file. Production must set `ADMIN_EMAILS` to the owner’s email and must not enable `LOCAL_ADMIN`. The first request initializes D1 with the curated catalogue; production migrations live in `drizzle/` and are packaged by Sites.

## Validation

```bash
npm run lint
npx tsc --noEmit --incremental false
npm test
```
