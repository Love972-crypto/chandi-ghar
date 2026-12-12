# Chandi Ghar

A mobile-first online storefront for **Chandi Ghar**, a 925 silver jewellery shop in Chandigarh, with a private owner dashboard. Customers browse rings, bangles, kadas, chains, panjeba and sets, see a clear price breakup, try the monthly kitty-plan calculator and send enquiries. The owner edits the whole catalogue, business details and kitty plan, and reads enquiries, from `/admin`.

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Turso](https://img.shields.io/badge/Turso-libSQL-4FF8D2?logo=turso&logoColor=black)
![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?logo=vercel&logoColor=white)
![Node](https://img.shields.io/badge/Node.js-22.x-339933?logo=nodedotjs&logoColor=white)

---

## What problem it solves

A small silver jewellery shop needs a good-looking website that:

- shows its pieces with honest, easy-to-read prices (silver weight × rate + making charge − discount + tax),
- explains its monthly **kitty plan** (save a fixed amount every month for a set number of months),
- collects customer enquiries without spam or duplicates, and
- can be updated by the owner from a phone, **without a developer**.

Chandi Ghar does all of this in one Next.js app. The public site is the shop window; `/admin` is the owner's back office. Data is kept in a Turso (libSQL) database and product photos in Vercel Blob – or, on your own computer, in a local SQLite file and a local folder.

**Who uses it:** shoppers (storefront and product pages) and the shop owner (admin dashboard).

---

## Features

### Storefront

| Feature | What it does |
| --- | --- |
| Editorial home page | Hero section, category tiles, services, opening hours and contact section, all driven by data the owner can edit. |
| Catalogue | Product grid with category filters and a search box (matches name, short description and category). |
| Quick view and sharing | Open a product in a quick-view panel; share it with the phone's native share sheet, or copy the link if sharing is not available. |
| Product pages | `/product/<slug>` shows the gallery, purity, weight, stock status, full price breakup, related pieces from the same category, and an enquiry form. |
| Transparent pricing | Price = silver value (weight × rate per gram) + making charge − discount, then tax (default 3%). Calculated by `calculateProductPrice()` in `app/lib/types.ts`. |
| WhatsApp button | "Ask on WhatsApp" link with a pre-filled message, shown only when the owner has set a WhatsApp number. |
| Kitty plan calculator | Slider to pick a monthly amount (default ₹1,000–₹10,000 in ₹1,000 steps, 10 months) with the total shown; sends a kitty enquiry. |
| Contact form | Name, mobile and/or email, and message. Saved as an enquiry for the owner. |
| Visit counter | Counts one visit per browser per day (India time) for the owner's dashboard. |
| Polished UI | Scroll reveal animations (switched off for "reduce motion" users), a custom cursor on mouse devices only, Google fonts (Manrope and Cormorant Garamond), Open Graph and Twitter preview images. |

### Owner dashboard (`/admin`)

| Feature | What it does |
| --- | --- |
| Secure sign-in | Email + password. Only emails listed in `ADMIN_EMAILS` are accepted, and the password is checked against a PBKDF2-SHA256 hash. |
| Overview | Greeting, visits in the last 30 days, recent messages and quick links to the most-used settings. |
| Store details | Edit brand name, headline, tagline, owner name, phone, WhatsApp, email, address, city, maps link, Instagram, opening hours and services. |
| Products | Create, edit, hide/show, feature or delete products; set weight, silver rate per gram, making charge, discount, tax %, purity, stock status and gallery. |
| Categories | Create, rename, reorder, hide or delete categories. A category with products cannot be deleted; renaming a slug moves its products with it. |
| Image uploads | Upload JPG, PNG or WebP up to 4 MB. The file's real type is checked from its first bytes, not just its name. |
| Kitty settings | Set minimum, maximum and step amount (₹1,000–₹10,000, rounded to ₹1,000), duration (1–24 months), on/off and a note. |
| Messages | Read all enquiries (contact, product, kitty), mark them new/read/resolved, or delete them. |
| Media cleanup | When a product or category stops using an uploaded image, the file is deleted. Uploads left unused for over a day are cleaned up when the dashboard loads. |
| Publish safety | A product or category cannot be made visible without an image, and a product cannot be published in a hidden category. |

### Protection built in

| Protection | Details |
| --- | --- |
| Login rate limit | 5 attempts per 15 minutes per client. |
| Enquiry rate limit | 6 enquiries per 10 minutes per client; identical enquiries within 10 minutes are saved only once. |
| Visit rate limit | 30 visit pings per 10 minutes per client; one counted visit per client per day. |
| Same-origin checks | Admin write requests (and login/logout) must come from the site's own origin. |
| Session cookie | HMAC-signed, 8-hour, `HttpOnly`, `SameSite=Strict`; in production it uses the `__Host-` prefix and `Secure` flag. |
| No search indexing of admin | `/admin` sets `robots: noindex, nofollow`. |

---

## How it works

```mermaid
flowchart LR
    S["Shopper's browser<br/>storefront and product pages"] -->|"server render"| N["Next.js app<br/>App Router"]
    S -->|"POST /api/enquiries<br/>POST /api/visits"| N
    O["Owner's browser<br/>/admin"] -->|"login, data, upload"| N
    N --> A["Abuse control<br/>rate limits and de-dupe"]
    N --> D[("Turso libSQL<br/>or local .data SQLite")]
    N --> B["Vercel Blob<br/>or local .data/media"]
    A --> D
```

Step by step:

1. **First request sets up the database.** `ensureDatabase()` in `db/bootstrap.ts` creates all tables if they are missing, runs a few one-time fixes (tracked in the `app_metadata` table), and – on an empty database – seeds the starter catalogue from `app/lib/default-data.ts` (6 categories, 6 products, store settings, kitty settings).
2. **Storefront is rendered on the server.** `app/page.tsx` and `app/product/[slug]/page.tsx` call `getStorefrontData()`, which loads settings, active categories, visible products and kitty settings, then hands them to the client components for the interactive parts.
3. **Shopper actions go through API routes.** Enquiries post to `/api/enquiries`; the route validates the fields, checks the product or kitty amount is real, applies the rate limit and de-duplication (`app/lib/abuse-control.ts`), then saves the enquiry. Visits post to `/api/visits` and increment a per-day counter.
4. **Client fingerprints are hashed.** Rate limits use a SHA-256 hash of the client address (from Vercel's forwarded-for headers on Vercel; a single shared bucket when self-hosted) plus browser details, so raw IPs are not stored.
5. **Owner signs in.** `/api/admin/login` checks the email allowlist and PBKDF2 hash (`app/lib/admin-auth.ts`), then sets a signed session cookie.
6. **Owner edits data.** The dashboard reads everything from `GET /api/admin/data` and saves changes with `PUT /api/admin/data` (`resource` = settings, kitty, category, product or enquiry). Every call passes through `requireAdmin()`.
7. **Images are stored.** `/api/admin/upload` checks the image, then `storeMedia()` puts it in Vercel Blob (on Vercel, or when a Blob token is set) or writes it to `.data/media` locally. Local files are served by `/api/media/...`; Blob files are served from their public URL.
8. **Unused images are removed.** When products or categories change, any image no longer referenced anywhere is deleted from storage and from the `media` table.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router, route handlers, server components) |
| UI | React 19, Tailwind CSS 4 (via PostCSS), `lucide-react` icons, `next/font` Google fonts |
| Language | TypeScript 5.9 |
| Database | Turso / libSQL via `@libsql/client`; local SQLite file in development |
| Schema tooling | Drizzle ORM schema + Drizzle Kit migrations (the app itself runs raw SQL through a small adapter in `db/index.ts`) |
| File storage | Vercel Blob (`@vercel/blob`); local folder in development |
| Auth | Node `crypto`: PBKDF2-SHA256 password hash, HMAC-SHA256 session tokens |
| Tests | Node.js built-in test runner against a real production build |
| Linting | ESLint 9 with TypeScript, React, React Hooks, jsx-a11y and Next.js rules |
| Hosting | Vercel |

---

## Run it locally

### Prerequisites

- Node.js **22.x**
- npm

### Commands

```bash
npm install
npm run dev          # dev server on http://127.0.0.1:3000 (loopback only)
npm run dev:lan      # dev server on your Wi-Fi so you can open it on a phone
npm run build        # production build
npm run start        # run the production build
npm run lint         # ESLint
npm test             # build, start, and run the end-to-end tests
npm run db:generate  # generate Drizzle migrations after editing db/schema.ts
npm run auth:secrets # generate a new owner password, password hash and session secret
```

Without any Turso settings, local development uses `.data/chandi-ghar.db` and `.data/media` (both git-ignored and created automatically).

### Using the admin locally

You have two options:

- **Quick local preview:** create an ignored `.env.local` file with `LOCAL_ADMIN=true` and run `npm run dev`. This passwordless bypass works **only** in development, only on `localhost`/`127.0.0.1`, and only when started with `npm run dev`.
- **Real login:** run `npm run auth:secrets`, keep the printed owner password in a password manager, and put the printed `ADMIN_PASSWORD_HASH` and `AUTH_SECRET` plus your own `ADMIN_EMAILS` in `.env.local`.

`npm run dev:lan` prints the address to open on your phone and always turns the passwordless bypass off, so `/admin` still needs a real login there.

---

## Configuration

Copy the variable names from `.env.example` into `.env.local` (local) or your Vercel project settings (production). Never commit real values.

| Variable | Meaning |
| --- | --- |
| `TURSO_DATABASE_URL` | Turso/libSQL database URL. Leave empty locally to use `.data/chandi-ghar.db`. Required on Vercel. |
| `TURSO_AUTH_TOKEN` | Auth token for a remote Turso database. Required when the URL is remote. |
| `TURSO_DATABASE_TURSO_AUTH_TOKEN` | Alternative name for the same token, used by Vercel's Turso integration with a custom prefix. |
| `BLOB_READ_WRITE_TOKEN` | Token for older Vercel Blob stores. New stores connected in Vercel work without it. |
| `ADMIN_EMAILS` | Email address(es) allowed to sign in to `/admin` (comma, semicolon or newline separated). |
| `ADMIN_PASSWORD_HASH` | PBKDF2-SHA256 hash of the owner password, in the format printed by `npm run auth:secrets` (600,000–2,000,000 iterations). |
| `AUTH_SECRET` | 32-byte random secret (base64url) used to sign session cookies. Generated by `npm run auth:secrets`. |
| `LOCAL_ADMIN` | `true` enables the passwordless admin for local `npm run dev` only. Never set it in production. |
| `CHANDI_ALLOW_DEFAULTS` | `true` lets a non-Vercel production run fall back to the built-in sample catalogue if the database is unreachable (development does this automatically). |
| `CHANDI_ALLOWED_DEV_ORIGINS` | Set automatically by `npm run dev:lan` so the dev server accepts your LAN address. |
| `CHANDI_LOCAL_ADMIN_BINDING` | Set automatically by the dev script (`loopback` or `lan`); the local admin bypass needs `loopback`. |

All three of `ADMIN_EMAILS`, `ADMIN_PASSWORD_HASH` and `AUTH_SECRET` must be valid, or the login route answers "Owner login is not configured."

---

## Deploy to Vercel

1. Import the repository into Vercel (or deploy the folder with the Vercel CLI).
2. Connect a Turso database and make sure `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are set. On Vercel the app refuses to start the database without a remote URL and token.
3. Connect a **public** Vercel Blob store. New stores use Vercel's automatic credentials; older stores can provide `BLOB_READ_WRITE_TOKEN`.
4. Run `npm run auth:secrets` on your computer, store the owner password safely, and add `ADMIN_PASSWORD_HASH` and `AUTH_SECRET` to Vercel.
5. Set `ADMIN_EMAILS` to the owner's email address. Do **not** set `LOCAL_ADMIN`.
6. Deploy. The first request creates the tables and seeds the starter catalogue.

---

## Tests

```bash
npm run lint
npx tsc --noEmit --incremental false
npm test
```

`npm test` builds the app, starts the production server on a local port with a throw-away SQLite database and test-only owner credentials, and runs four end-to-end checks (`tests/rendered-html.test.mjs`):

1. The storefront and a product page render correctly.
2. Admin APIs reject anonymous requests and accept a real owner session.
3. An enquiry can be sent, seen in the admin data, and deleted.
4. A product image can be uploaded, used, and is cleaned up when the product is deleted.

The test database files are removed afterwards.

---

## Folder map

```text
.
├── app/
│   ├── page.tsx                     # Home page (server) -> StorefrontClient
│   ├── layout.tsx                   # Fonts, metadata, social preview, viewport
│   ├── globals.css                  # All storefront and admin styles
│   ├── components/
│   │   ├── StorefrontClient.tsx     # Interactive home page: catalogue, search, quick view, kitty, contact
│   │   ├── Brand.tsx                # Logo/brand lockup
│   │   └── CustomCursor.tsx         # Custom cursor for mouse users
│   ├── product/[slug]/              # Product detail page and its client component
│   ├── admin/                       # /admin page and the owner dashboard (AdminClient.tsx)
│   ├── api/
│   │   ├── enquiries/route.ts       # POST: save a contact/product/kitty enquiry
│   │   ├── visits/route.ts          # POST: count a daily visit
│   │   ├── media/[...key]/route.ts  # GET: serve local uploads or redirect to Blob
│   │   └── admin/
│   │       ├── login/route.ts       # POST: owner sign-in
│   │       ├── logout/route.ts      # POST: clear session
│   │       ├── status/route.ts      # GET: is the visitor signed in / authorised
│   │       ├── data/route.ts        # GET all admin data, PUT changes
│   │       └── upload/route.ts      # POST: upload a product/category image
│   └── lib/
│       ├── admin-auth.ts            # Password check, session tokens, cookies, same-origin checks
│       ├── abuse-control.ts         # Hashed fingerprints, rate limits, de-duplication
│       ├── media-storage.ts         # Vercel Blob or local-folder storage
│       ├── store-data.ts            # Loads storefront data from the database
│       ├── default-data.ts          # Starter catalogue and settings used for seeding
│       └── types.ts                 # Shared types and the price calculation
├── db/
│   ├── index.ts                     # libSQL client + small prepared-statement adapter
│   ├── bootstrap.ts                 # Creates tables, seeds once, runs one-time fixes
│   └── schema.ts                    # Drizzle schema (same tables, for tooling)
├── drizzle/                         # Generated SQL migrations and snapshots
├── public/                          # Generated jewellery images and social preview image
├── scripts/
│   ├── dev-server.mjs               # Starts `next dev` on loopback or LAN with the right flags
│   └── generate-admin-secrets.mjs   # Prints a new owner password, hash and session secret
├── tests/rendered-html.test.mjs     # End-to-end tests against a production build
├── .env.example                     # Variable names to copy
├── next.config.ts                   # Allows LAN dev origins when set
└── package.json                     # Scripts and dependencies
```

---

## Good to know

- **Generate your own admin secrets.** Do not reuse any sample hash or secret you find in example files. Always run `npm run auth:secrets` and keep the password somewhere safe – it cannot be recovered from the hash.
- **The seed runs only once.** The starter catalogue is added only to a completely empty database. After that, all changes come from the admin dashboard. The seeded store settings come from `app/lib/default-data.ts` and have empty phone/WhatsApp/email – update them in **Admin → Store** before going live.
- **Prices are stored per product.** Each product has its own silver rate per gram; changing the rate means editing products in the dashboard.
- **Local data is git-ignored.** `.data/` holds the local database and uploads. Deleting it gives you a fresh, re-seeded store on the next request.
- **Self-hosted rate limits are shared.** Outside Vercel the app cannot see the real client IP, so all visitors share one rate-limit bucket. On Vercel each client gets its own.
- **`npm run dev` is required for the local admin bypass.** Running `next dev` directly does not set the loopback flag, so the bypass stays off.
- **Product deletion is permanent.** Deleting a product or category also deletes any images that nothing else uses.
- **This is not the Next.js you may know.** The project uses Next.js 16; read the docs bundled in `node_modules/next/dist/docs/` before changing framework-level code (see `AGENTS.md`).
