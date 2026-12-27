# UniLoop

**Campus deals. Second chances.**  
A full-stack campus marketplace built for **Merry Hacks** (Fintech & Digital Commerce) where students buy and sell second-hand essentials using **Supabase PostgreSQL** and **Stripe Checkout (test mode)**.

## Architecture

- **Frontend**: Existing UniLoop editorial UI preserved verbatim (purple `#5b34b5` & lavender `#efecf4` design system, dark mode, animations) inside **Next.js 14 (App Router) + TypeScript**.
- **Backend APIs**: Next.js Route Handlers (`src/app/api/**`) with **Zod** validation, sliding-window rate limiting, origin/CSRF checks, and server-only secret handling.
- **Database**: **Supabase PostgreSQL** with foreign keys, constraints, indexes, full-text search index, Row-Level Security (RLS), and atomic PL/pgSQL RPC functions (`reserve_listing_for_checkout`, `release_listing_reservation`, `confirm_order_payment`, `cleanup_expired_reservations`).
- **Payments**: **Stripe Checkout (test mode)** with server-derived integer minor-unit pricing (`INR` paise), atomic 30-minute reservations before session creation, rollback on failure, and **signature-verified, idempotent webhooks** (`POST /api/stripe/webhook`). Orders are never marked paid from a redirect URL.
- **Auth**: **Supabase Auth** (email/password + magic link OTP). Optional cryptographically signed `HttpOnly` local demo accounts are available in development and disabled on public production deployments unless explicitly enabled.

## Setup Commands

Requires **Node.js >= 20**.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

### Build & Typecheck

```bash
npm run typecheck
npm run build
npm start
```

## Environment Variables

Configure these in `.env.local` locally and in your Embarko dashboard for deployment (see `.env.example`):

| Variable | Where to find / purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API (public anon key) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API (**server-only**, never expose) |
| `STRIPE_SECRET_KEY` | Stripe Dashboard → Developers → API keys (`sk_test_...`, **server-only**) |
| `STRIPE_WEBHOOK_SECRET` | Stripe CLI (`stripe listen`) or Dashboard webhook (`whsec_...`, **server-only**) |
| `APP_URL` | `http://localhost:3000` locally, or your public Embarko HTTPS URL |
| `DEFAULT_CURRENCY` | `INR` (ensure your Stripe test account supports INR, or switch to `USD`) |
| `ALLOW_DEMO_AUTH` | `false` on public deployments; keep `false` unless protected with `DEMO_SESSION_SECRET` |
| `DEMO_SESSION_SECRET` | Optional 16+ char random secret required if enabling demo auth in production |
| `CHECKOUT_RESERVATION_MINUTES` | Defaults to `30` minutes |

## Supabase Migration & Seed Steps

1. Create a Supabase project (or start local Supabase via `supabase start`).
2. Run [supabase/migrations/0001_initial_schema.sql](supabase/migrations/0001_initial_schema.sql) in the **SQL Editor** (or `supabase db push`).
3. Run [supabase/seed.sql](supabase/seed.sql) in the **SQL Editor** to seed **8 realistic campus listings** and two optional demo accounts.

## Demo Accounts (Hackathon Testing)

When seeded via `supabase/seed.sql` (or when running locally without Supabase keys):

- **Seller**: `demo-seller@uniloop.campus` / `UniLoopDemo123!` (Priya M., North Campus)
- **Buyer**: `demo-buyer@uniloop.campus` / `UniLoopDemo123!` (Aarav S., City Campus)

On public production deployments (`NODE_ENV=production`), `POST /api/auth/demo` is automatically blocked (`403`) unless you explicitly set `ALLOW_DEMO_AUTH=true` and a strong `DEMO_SESSION_SECRET`.

## Stripe Test Mode & Webhook Forwarding

1. Enable **Test mode** in the Stripe Dashboard and copy your `sk_test_...` key into `STRIPE_SECRET_KEY`.
2. Note on **INR**: If your Stripe test account does not support INR for Checkout, set `DEFAULT_CURRENCY=USD` in `.env.local` (and update seeded currencies if needed).
3. Forward webhooks locally using the Stripe CLI:

```bash
stripe listen --forward-to http://localhost:3000/api/stripe/webhook
```

4. Copy the printed `whsec_...` signing secret into `STRIPE_WEBHOOK_SECRET` and restart `npm run dev`.
5. Test events handled by `POST /api/stripe/webhook`:
   - `checkout.session.completed` (checks `payment_status === 'paid'`)
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed` (releases reservation)
   - `checkout.session.expired` (releases reservation)
   - `charge.refunded` (marks order `refunded`)

## Embarko Deployment Instructions

Configured per `https://embarko.ai/docs/prerequisites`:

- **No Dockerfile** — Embarko auto-detects Next.js from `package.json`.
- **Dynamic `PORT` & `0.0.0.0` binding**: `start` runs `next start -H 0.0.0.0`, which respects Embarko's dynamic `PORT` environment variable automatically.
- **Persistent local storage**: Local demo fallback (if ever used) writes to `DATA_DIR` when set.
- **Build command**: `npm run build`
- **Start command**: `npm start`
- **Health endpoint**: `GET /api/health`
- **Production env vars**: Set all variables from `.env.example` in Embarko (keep Stripe in **test mode** `sk_test_...` and `ALLOW_DEMO_AUTH=false`).
- **Public webhook URL**: After deployment (once authorized), create a Stripe **test-mode** webhook endpoint pointing to:
  ```
  https://<your-embarko-domain>/api/stripe/webhook
  ```
  Subscribe to: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`. Copy its signing secret into Embarko's `STRIPE_WEBHOOK_SECRET`.
- **Do not include** `node_modules`, `.next`, `.git`, or `.env*` files in deployments.

## Hackathon Demo Steps

1. Browse seeded campus listings, search (`lamp`), filter by category/campus, and sort by biggest savings.
2. Sign in as **Demo Seller** (or a real Supabase user) → **Sell an Item** → publish a new listing.
3. Sign in as **Demo Buyer** → heart a listing → verify it appears in **Saved Finds**.
4. Open an available listing → **Buy Now** → **Continue to Stripe Checkout** → complete test payment with card `4242 4242 4242 4242`.
5. Return to UniLoop → dashboard polls until the **verified Stripe webhook** confirms `payment_status = paid`.
6. Schedule campus pickup as the buyer → switch to seller → **Mark collected** (buyer cannot collect!).
7. Check **Campus Impact** — confirmed purchases, collected items, estimated student savings, popular categories, and 7-day activity update from real database rows.

## API Verification Script

Run the automated end-to-end API tests (flows A–M) against a running local server:

```bash
npm run test:flows
```

Set `STRIPE_WEBHOOK_SECRET` (with `STRIPE_SECRET_KEY` configured) to also execute live signed webhook confirmation, duplicate rejection, expiry release, sold-item rejection, pickup transition, and Campus Impact assertions.

## Known Limitations

- Single Stripe test account MVP — seller payouts / Stripe Connect are intentionally out of scope.
- Photo uploads use client-side resized data URLs (bounded at ~375 KB, JPEG/PNG/WebP) or validated `http(s)` URLs; migrate to Supabase Storage for larger high-resolution production media.
- Rate limiter is in-memory per server instance (swap for Redis/Upstash for multi-instance production scaling).
- Node.js was not pre-installed in the initial build environment, so `npm install`, `tsc --noEmit`, `npm run build`, and `npm run test:flows` should be executed once Node.js 20+ is installed locally.
