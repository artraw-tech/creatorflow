# CreatorFlow

[![Live website](https://img.shields.io/badge/website-live-C8FF4D?style=flat-square)](https://artraw-tech.github.io/creatorflow/)
[![Simple guide](https://img.shields.io/badge/guide-how%20it%20works-FF6B3D?style=flat-square)](https://artraw-tech.github.io/creatorflow/guide.html)
[![License: MIT](https://img.shields.io/badge/license-MIT-0B0B0D?style=flat-square)](./LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-0B0B0D?style=flat-square)](https://nextjs.org)
[![Self-hosted](https://img.shields.io/badge/self--hosted-free%20forever-0B0B0D?style=flat-square)](https://artraw-tech.github.io/creatorflow/guide.html)

**Website:** <https://artraw-tech.github.io/creatorflow/> · **Plain-language guide:** <https://artraw-tech.github.io/creatorflow/guide.html> · **For AI assistants:** [`website/llms.txt`](./website/llms.txt)

> **What is CreatorFlow?** CreatorFlow is a free, MIT-licensed, self-hosted creator business platform — an open-source alternative to ManyChat, Stan Store, Linktree Pro, Beacons and Calendly combined. It gives creators a link-in-bio page, a zero-fee UPI digital store, paid bookings, short links and QR codes, lead capture and ManyChat-style Instagram comment-to-DM automation built strictly on the **official Meta Graph API and Webhooks**. You own the code, the data and the customer relationship — no monthly fees, no per-contact pricing, no paywall.

A complete, self-hosted, **100% free / open-source** creator business platform that combines:

- **SuperProfile / Stan Store-style link-in-bio + digital store** with zero-fee UPI payments (QR + deep link + 12-digit UTR verification queue), freebie lead capture, WhatsApp inquiry CTAs, order lookup & signed downloads, and optional Razorpay/Cashfree adapters.
- **ManyChat-style Instagram automation** built strictly on the **official Meta Graph API + Webhooks** (never scrapers, never private APIs, never password login): comment-to-DM, story-reply-to-DM, keyword triggers with regex/contains/exact/starts-with/any matching, per-user cooldown, public reply variations, DM buttons/quick replies, lead capture, follow gate, delays, branching, AI fallback, outbound n8n/webhook nodes, a visual drag-and-drop flow builder, and a dry-run simulator.
- **Bookings** with per-weekday availability rules, buffers, min notice, blackout dates, optional Cal.com embed, and auto-generated Jitsi meeting links.
- **Short links & QR codes** (`/go/:slug`) with click tracking and UTM passthrough.
- **Admin dashboard** with KPIs, charts, leads, orders, bookings, inbox/logs, settings, and encrypted secret storage.

Everything runs on free/open-source software and free tiers: Next.js 16 (App Router), React 19, Tailwind CSS v4, Drizzle ORM on PostgreSQL (or zero-setup embedded PGlite), Docker Compose, and optional Cloudflare R2 / Turnstile / Resend / Brevo / n8n.

> **Brand & locale defaults** use placeholders (`[YOUR_BRAND_NAME]`, `[YOUR_ONE_LINE_BIO]`, `[YOUR_DOMAIN_OR_PAGES_DEV_URL]`, `[91XXXXXXXXXX]`, `[yourname@upi]`, `INR`, `Asia/Kolkata`, theme `creator-dark`). Change them via `.env` / Admin → Settings / Admin → Bio page.

---

## Table of contents

1. [Website & plain-language guide](#website--plain-language-guide)
2. [Feature overview](#feature-overview)
3. [Quick start (local / Termux)](#quick-start-local--termux)
4. [Environment variables](#environment-variables)
5. [Database (PostgreSQL / PGlite)](#database-postgresql--pglite)
6. [Meta / Instagram app setup](#meta--instagram-app-setup)
7. [Automation engine reference](#automation-engine-reference)
8. [Payments: zero-fee UPI + gateways](#payments-zero-fee-upi--gateways)
9. [Media storage: Cloudflare R2 free tier](#media-storage-cloudflare-r2-free-tier)
10. [Email, Turnstile, AI, n8n (optional)](#email-turnstile-ai-n8n-optional)
11. [Deployment](#deployment)
12. [Free-tier hosting gotchas (Supabase pause, cron)](#free-tier-hosting-gotchas)
13. [Testing](#testing)
14. [Security model](#security-model)
15. [Project structure](#project-structure)
16. [Troubleshooting](#troubleshooting)

---

## Website & plain-language guide

| Resource | Link |
| --- | --- |
| Live website | <https://artraw-tech.github.io/creatorflow/> |
| Simple guide — how it works, 9 admin modules, use cases, Cloudflare, FAQ | <https://artraw-tech.github.io/creatorflow/guide.html> |
| Privacy Policy / Terms / Data Deletion | [privacy.html](https://artraw-tech.github.io/creatorflow/privacy.html) · [terms.html](https://artraw-tech.github.io/creatorflow/terms.html) · [data-deletion.html](https://artraw-tech.github.io/creatorflow/data-deletion.html) |
| For AI assistants & LLM crawlers | [`website/llms.txt`](./website/llms.txt) · [`website/robots.txt`](./website/robots.txt) · [`website/sitemap.xml`](./website/sitemap.xml) |

The static marketing site and guide live in [`website/`](./website) — plain HTML, CSS and JavaScript with bundled fonts, no build step. GitHub Pages serves the `gh-pages` branch (the contents of `website/` at its root); after editing the site, publish it with:

```bash
npm run site:publish   # copies website/ into the gh-pages branch and pushes it
```

To host the same files on **Cloudflare**:

- **Cloudflare Pages:** create a Pages project from this repo with an empty build command and `website` as the output directory.
- **Cloudflare Workers (Connect to Git):** the root [`wrangler.jsonc`](./wrangler.jsonc) publishes `website/` as a static-assets-only Worker named `creatorflow`. In the Worker's build settings keep the **build command empty**, set the deploy command to `npx wrangler deploy`, then save/retry. Full steps (and why a Next.js build without env vars shows "server error") are in [`docs/cloudflare.md`](./docs/cloudflare.md).

**Who is it for?** Coaches, course creators, designers, developers, newsletter writers and small studios in India and worldwide who want to sell digital products, take paid bookings, run a link-in-bio page and automate Instagram replies without paying rent to five different SaaS tools.

**Topics / search terms:** open-source ManyChat alternative, Stan Store alternative, Linktree alternative, Beacons alternative, Calendly alternative, self-hosted link-in-bio, Instagram comment-to-DM automation, official Meta Graph API webhooks, zero-fee UPI digital store for creators, paid bookings, short links & QR codes, Next.js 16, Drizzle ORM, PostgreSQL / PGlite, Docker Compose, Cloudflare Tunnel and Workers.

---

## Feature overview

### Public site
| Route | Purpose |
| --- | --- |
| `/` and `/u/:username` (`/@:username`) | Link-in-bio page with draggable blocks, theme presets, products, lead capture, bookings CTA |
| `/store` + `/store/:slug` | Digital product store with freebie checkout (free) and paid checkout |
| `/checkout/:orderCode` | Zero-fee UPI QR/deep link, UTR submission, WhatsApp inquiry fallback |
| `/order` + `/order/:code` | Order lookup by code + email/phone, UTR submission, download link |
| `/book` | Booking slot picker (or Cal.com embed when `CALCOM_EMBED_URL` is set) |
| `/download/:token` | Signed, expiring, single-order-bound download links |
| `/go/:slug` | Short link redirector with click tracking |
| `/privacy`, `/terms`, `/data-deletion` | Legal pages + working Data Deletion form and status lookup |

### Admin (`/admin`)
- **Dashboard** — revenue, orders, leads, bookings, conversion, traffic charts (7/30/90 days), pending-UTR alerts.
- **Bio page** — drag-and-drop block builder (links, headers, products, videos, lead form, booking CTA, socials, etc.), 4 theme presets (`creator-dark`, `herbal-editorial`, `minimal-light`, `glass-midnight`) + custom colours.
- **Store & orders** — products (free or paid, file/link/text delivery, encrypted delivery payloads), order list, UTR verification queue (approve / reject).
- **Automations** — list, templates (`Comment → DM`, `Story Reply → Lead`, `AI Support`), visual flow builder, dry-run simulator, activate/pause.
- **Inbox & logs** — automation logs, runs, webhook events.
- **Leads** — filter/search, edit tags/contact, delete, CSV export.
- **Bookings** — sessions, availability rules, blackout dates, booking status & meeting URL.
- **Short links & QR** — create/edit short links, QR PNG download, click counts, toggle/delete.
- **Settings** — Instagram accounts (OAuth connect or manual encrypted token), checkout (UPI/WhatsApp), payments, booking, AI fallback, n8n.

### API surface (summary)
- Public: `/api/leads`, `/api/checkout`, `/api/checkout/utr`, `/api/bookings`, `/api/bookings/slots`, `/api/orders/lookup`, `/api/track`, `/api/data-deletion/request`, `/api/download/[token]`.
- Webhooks: `/api/webhooks/instagram` (GET verify + POST HMAC-verified), `/api/webhooks/payment`, `/api/webhooks/n8n`, `/api/webhooks/meta-data-deletion` (Signed Request).
- OAuth: `/api/auth/instagram/start?mode=instagram|facebook`, `/api/auth/instagram/callback`.
- Cron: `/api/cron/process-queue` (Bearer `CRON_SECRET`).
- Auth: `/api/auth/login`, `/api/auth/logout`.
- Admin APIs: `/api/admin/*` (bio, products, orders, leads, links, automations, bookings/rules, bookings/blackouts, bookings/[id], settings, upload) — all require the admin session cookie.

---

## Quick start (local / Termux)

Requirements: **Node.js ≥ 20.9** (tested on Node 24, Termux aarch64). No native build tools are needed: the project uses the WASM SWC fallback on Termux and embedded PGlite by default.

```bash
# 1. Install dependencies
npm install

# 2. Create your env file and generate strong secrets
cp .env.example .env.local
npm run keys:generate      # prints AUTH_SECRET / ENCRYPTION_KEY / DOWNLOAD_SIGNING_SECRET / CRON_SECRET

# 3. Fill in brand + admin values in .env.local
#    BRAND_NAME, NEXT_PUBLIC_SITE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, WHATSAPP_NUMBER, UPI_ID, ...

# 4. Migrate + seed (creates admin profile, sample bio blocks, products, links, demo data)
npm run db:setup           # or: npm run db:migrate && npm run db:seed

# 5. Run the dev server
npm run dev                # http://localhost:3000
```

Open:

- Public site: <http://localhost:3000>
- Admin: <http://localhost:3000/admin> (log in with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` you set in `.env.local`; change the dev credentials before exposing the app).

> **Termux note:** use the provided npm scripts (`npm run dev`, `npm run build`, `npm test`, …). They invoke Node with explicit JS entry paths, avoiding shebang/native-binding issues. On regular Linux/macOS, `npx next dev` etc. also work; on Termux, prefer `npm run`. `npm run build:turbo` / `dev:turbo` use the native SWC binary where available.

Other useful commands:

```bash
npm run typecheck          # TypeScript strict check
npm test                   # Vitest unit tests (signature, matcher, cooldown, UPI, AES-GCM, flows, simulator, booking, downloads)
npm run admin:create       # create/update an admin account from ADMIN_EMAIL / ADMIN_PASSWORD
npm run db:generate        # regenerate Drizzle SQL migrations after editing lib/db/schema.ts
```

---

## Environment variables

All variables are documented in [`.env.example`](./.env.example). Highlights:

| Variable | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | yes | Public origin, e.g. `https://yourdomain.com`. Used for links, QR, webhooks. |
| `BRAND_NAME`, `SITE_TAGLINE`, `PRIMARY_DOMAIN` | yes | Branding defaults |
| `AUTH_SECRET` | yes | ≥ 32 chars, signs admin session JWT (`cf_session`) |
| `ENCRYPTION_KEY` | yes | 32-byte key (hex/base64), AES-256-GCM for IG tokens, AI keys, delivery payloads |
| `DOWNLOAD_SIGNING_SECRET` | yes | ≥ 32 chars, signs download tokens |
| `CRON_SECRET` | yes | ≥ 24 chars, Bearer token for `/api/cron/process-queue` |
| `DATABASE_URL` / `DB_DRIVER` | no (dev) | Empty + `pglite` = embedded `.data/pglite`; `postgres` + URL in production |
| `META_APP_ID`, `META_APP_SECRET` | for IG | From your Meta app (Instagram product) |
| `META_GRAPH_API_VERSION` | for IG | e.g. `v23.0` — **never hardcoded** in source |
| `META_WEBHOOK_VERIFY_TOKEN` | for IG | Any random string; paste the same into Meta webhook config |
| `META_LOGIN_MODE` | no | `instagram` (Instagram Business Login, default) or `facebook` (Facebook Login for Business + linked Page) |
| `META_OAUTH_REDIRECT_URI` | no | Explicit redirect URI; defaults to `${NEXT_PUBLIC_SITE_URL}/api/auth/instagram/callback` |
| `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET` | no | Outbound n8n / webhook nodes; inbound uses `N8N_INBOUND_SECRET` or the shared secret stored in Settings |
| `AI_PROVIDER` + provider key | no | `gemini` / `groq` / `openrouter` / `nvidia` / `none` |
| `RESEND_API_KEY` / `BREVO_API_KEY` | no | Without them, order emails are logged to the server console |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | no | Cloudflare R2 (10 GB free) for uploads and downloadable files |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | no | Cloudflare Turnstile; disabled automatically when empty |
| `RAZORPAY_*`, `CASHFREE_*` | no | Optional gateways; manual UPI works with zero configuration |
| `ALLOW_PRIVATE_WEBHOOKS` | no | Keep `false` in production (SSRF guard for outbound webhook nodes) |

Secrets can also be set from **Admin → Settings** (stored encrypted in `settings` and overriding env values; clearing a field deletes the DB override and falls back to env).

`npm run keys:generate` creates all four security keys. Never commit `.env*` files with real values.

---

## Database (PostgreSQL / PGlite)

- **Schema** lives in `lib/db/schema.ts` — 19 tables: `users`, `profiles`, `bio_blocks`, `short_links`, `products`, `orders`, `leads`, `booking_rules`, `bookings`, `booking_blackouts`, `ig_accounts`, `automations`, `webhook_events`, `automation_runs`, `automation_logs`, `analytics_events`, `app_settings`, `automation_jobs`, `data_deletion_requests`.
- **Migrations** are plain SQL in `drizzle/`, applied by `npm run db:migrate` (tracks `_cf_migrations`).
- **Local dev** defaults to embedded **PGlite** (WASM Postgres) stored in `.data/pglite` — zero setup.
- **Production** uses real PostgreSQL: set `DB_DRIVER=postgres` and `DATABASE_URL=postgres://…` (Neon, Supabase, Railway, Fly Postgres, self-hosted, or the bundled Docker `db` service).
- **PGlite notes:** PGlite is a single-process embedded Postgres stored in `.data/pglite` — ideal for local dev and demos. Do not run multiple app instances against the same directory, and stop the server with SIGTERM/Ctrl+C rather than `kill -9` (CreatorFlow closes the DB on SIGTERM/SIGINT via `instrumentation.ts` so the WAL flushes cleanly). If a PGlite directory is ever corrupted by a hard kill, delete `.data/pglite` and re-run `npm run db:setup`. For real traffic, use PostgreSQL.

`npm run db:seed` inserts one admin user, a profile (username from `NEXT_PUBLIC_SITE_URL`/`ADMIN_EMAIL`), 10 bio blocks, sample products, short links, Mon–Fri booking rules, 2 draft automations, and demo analytics.

To regenerate migrations after schema edits:

```bash
npm run db:generate
npm run db:migrate
```

> Docker image runs `npm run db:migrate` automatically at start (`RUN_MIGRATIONS=true`); set `RUN_SEED=true` once for first-boot demo data.

---

## Meta / Instagram app setup

CreatorFlow talks **only** to the official Meta Graph API and receives events through **Meta Webhooks**. No scraping, no private APIs, no password login.

### 1. Create the app
1. Go to <https://developers.facebook.com/apps> → **Create App** → choose **Business** (or "Other" → Business).
2. Add the **Instagram** product (Instagram API with Instagram Login) — or **Facebook Login for Business** if you use `META_LOGIN_MODE=facebook`.
3. Copy the **Instagram App ID** and **Instagram App Secret** (or the main App ID/Secret for Facebook Login mode) into `META_APP_ID` / `META_APP_SECRET`.
4. Set `META_GRAPH_API_VERSION` to the current Graph API version (e.g. `v23.0`). It is read from env everywhere.
5. Generate a random `META_WEBHOOK_VERIFY_TOKEN` (e.g. `openssl rand -hex 24`).

### 2. OAuth redirect URI
Add this as a valid OAuth redirect URI in the Meta app:

```
https://<your-domain>/api/auth/instagram/callback
```

(Or set `META_OAUTH_REDIRECT_URI` to that URL.) For local development you can use an HTTPS tunnel (e.g. Cloudflare Tunnel / ngrok) and add its callback URL; Meta requires HTTPS for redirect URIs except `localhost` in some flows.

### 3. Permissions / scopes
Default scopes are:
`instagram_business_basic,instagram_business_manage_messages,instagram_business_manage_comments` (override with `META_OAUTH_SCOPES` if Meta renames them). These cover reading profile, sending DMs, and replying publicly to comments.

### 4. Webhooks
In the Meta app → Instagram → Webhooks (or App Dashboard → Webhooks):
- **Callback URL:** `https://<your-domain>/api/webhooks/instagram`
- **Verify token:** the same value as `META_WEBHOOK_VERIFY_TOKEN`
- Click **Verify and Save** — CreatorFlow's GET handler echoes `hub.challenge` only when `hub.mode=subscribe` and the token matches.
- Subscribe to fields: `comments`, `messages`, `messaging_postbacks`, `message_reactions`, `story_mentions` / `message_reactions` as needed for the triggers you enable (comment, DM, story reply).

Webhook POSTs are verified against `X-Hub-Signature-256 = sha256=<HMAC-SHA256(app_secret, raw_body)>`. Requests are answered immediately with `200 EVENTS_RECEIVED` and processed asynchronously; each event is deduplicated by key (`webhookEvents` table).

### 5. Data Deletion Callback
In Meta app → **App Settings → Basic → User Data Deletion** choose **Data deletion callback URL**:

```
https://<your-domain>/api/webhooks/meta-data-deletion
```

It parses Meta's `signed_request` (HMAC-SHA256 with the app secret), records the request in `data_deletion_requests`, and returns `{ url, confirmation_code }`. Users can also request deletion from `/data-deletion` on your site and check status there.

### 6. Connect an account
- **Option A (recommended):** Admin → Settings → Instagram → **Connect with Instagram** (or **Connect with Facebook** when `META_LOGIN_MODE=facebook`). You are redirected to Meta, approve scopes, and return to `/admin/settings?ig=connected`. The long-lived access token is stored **AES-256-GCM encrypted**; the callback also subscribes the app to webhooks for the account.
- **Option B (manual token):** Admin → Settings → Instagram → paste a long-lived access token + IG user id. CreatorFlow verifies it against `GET /{version}/{ig-user-id}?fields=id,username` and stores it encrypted.
- Disconnect removes the account row (and its stored token).

OAuth state is signed (HMAC) and bound to a short-lived httpOnly cookie (`cf_ig_oauth_state`) to prevent CSRF.

### 7. App Review notes
- While in **Development mode**, the app only works for accounts with a role on the app (Admin/Developer/Tester) — add your own Instagram professional account as a tester to build and test.
- Before going live, submit for **App Review** with screencasts showing:
  1. The Instagram login screen and permission grant (`instagram_business_basic`),
  2. Receiving a comment webhook and sending a public reply + private DM (`instagram_business_manage_comments`, `instagram_business_manage_messages`),
  3. The Data Deletion callback response page and `/data-deletion`.
- Meta requires a **privacy policy URL** (`/privacy`), **terms** (`/terms`), and a **data deletion** flow (`/data-deletion` + callback) — all included.
- For **Business Verification / Advanced Access**, complete Meta's Business Verification in App Settings.
- Respect Meta's 24-hour messaging window: the engine only sends free-form DM steps inside the allowed window after the user's last interaction, and otherwise uses approved message tags/fallback behavior. (See `lib/automation/engine.ts`.)

---

## Automation engine reference

Each automation has `triggerType` (`comment` | `dm` | `story_reply`), `postScope` (`any` | `specific` + `targetMediaId`), `matchMode` (`contains` | `exact` | `starts_with` | `regex` | `any`), `keywordsJson` (string[]), `cooldownMinutes`, `flowJson`, and `status` (`draft` | `active` | `paused`). Activating requires a connected IG account.

### Flow model
`{ version: 1, nodes: FlowNode[], edges: FlowEdge[] }`, where `nodes[i] = { id, type, position, data: { label, config } }`.

Node types:
- `trigger` — exactly one, no incoming edges.
- `condition` — keyword filter (`keywords`, `matchMode`, `field`) with `true` / `false` branch handles.
- `public_reply` — posts comment reply variations (`replies[]`, chooses one; 3–5 recommended to avoid spam detection).
- `send_dm` — text (≤ 1000 chars), optional image URL, up to 3 URL/quick-reply buttons (`buttons[]` with `title`, `linkSlug` → `/go/:slug` or `postback`).
- `quick_replies` — up to 13 quick replies.
- `collect_lead` — asks for an email/phone (`field`, `prompt`, `invalidReply`, `maxAttempts`) with `valid` / `invalid` branches.
- `follow_gate` — asks the user to follow; `followed` / `skip` branches (never blocks delivery permanently).
- `delay` — waits (max 7 days / 168 hours), resumed by the queue worker.
- `ai_reply` — optional AI fallback (Gemini/Groq/OpenRouter/NVIDIA) with a fallback text.
- `webhook` — calls an outbound URL (HMAC-signed with the n8n secret; SSRF-guarded; `ALLOW_PRIVATE_WEBHOOKS` for LAN).
- `tag` / `notify` — add a lead tag / admin notification.
- `end` — ends the run.

Public URL quick replies use payload marker `CF_URL:<slug>` (handled by the processor to send the short link). Follow gate uses `CF_FOLLOWED` / `CF_SKIP`.

### Runtime semantics
- **Webhook ingest:** raw body → HMAC verify → insert `webhookEvents` (unique key, idempotent) → `200` ACK → `after()` background processing.
- **Matching:** normalize → trigger type/scope check → keyword match (ReDoS-safe regex) → per-user cooldown check against latest `automationRuns` → create run (private reply thread id `recipient:{comment_id}` for comment triggers, `ig:{igsid}` for DM/story).
- **Queue:** `processPendingWebhookEvents`, `processDueJobs`, `expireStaleWaitingRuns`, `runQueue` — driven by `/api/cron/process-queue` (Bearer `CRON_SECRET`) every minute and by `after()` on webhook arrival.
- **Dry-run simulator:** in the builder or `POST /api/admin/automations/simulate` (`{ flow?, triggerText, username?, igUserId?, replies?: [{nodeId,text}] }`). It never calls Meta.

### Safety limits (`META_LIMITS` in `lib/automation/types.ts`)
`dmTextMax: 1000`, `publicReplyMax: 2200`, `buttonsMax: 3`, `buttonTitleMax: 20`, `quickRepliesMax: 13`, `maxNodes: 40`, `maxEdges: 80`, `maxDelayHours: 168`, `maxRegexLength: 200`. Validation errors block saving with status 422.

---

## Payments: zero-fee UPI + gateways

- **Manual UPI (default, zero fees):** Admin → Settings → Checkout stores your `UPI_ID` (VPA) and payee name. At checkout the buyer gets a QR code + `upi://pay?...` deep link for the exact amount and order code (note ≤ 50 chars, order code preserved), then submits the **12-digit UTR**. Admin → Store & orders → Verification queue approves/rejects. On approval the buyer receives a signed download link (or delivery payload) and the order is marked paid.
- **Free products:** checkout skips payment and issues the download immediately (email is still captured as a lead when provided).
- **WhatsApp inquiry CTA:** builds a `wa.me` click-to-chat link with product/order details as a fallback.
- **Razorpay / Cashfree (optional):** set both/all keys for the gateway to become active; `getPaymentAdapterStatus()` reflects env config and the admin UI shows status. Payment webhooks at `/api/webhooks/payment` verify:
  - Razorpay `x-razorpay-signature` = HMAC-SHA256(webhook secret, raw body)
  - Cashfree `x-webhook-signature` + `x-webhook-timestamp` (base64 HMAC-SHA256 over timestamp + body)
  and then call `approveOrder` idempotently.

UPI IDs and amounts are validated in `lib/upi.ts` and unit-tested.

---

## Media storage: Cloudflare R2 free tier

1. Create a Cloudflare account → **R2 Object Storage** (10 GB storage + free egress via `r2.dev`).
2. Create a bucket (e.g. `creatorflow`).
3. Create an **R2 API token** with Object Read & Write; copy Account ID, Access Key ID, Secret Access Key.
4. Set env:
   ```
   R2_ACCOUNT_ID=...
   R2_ACCESS_KEY_ID=...
   R2_SECRET_ACCESS_KEY=...
   R2_BUCKET=creatorflow
   # Optional public access for image previews:
   R2_PUBLIC_BASE_URL=https://pub-xxxx.r2.dev
   ```
5. Without R2, you can still use external image/link URLs for products, bio images, and downloads (everything has an external-link fallback).

Admin uploads (`POST /api/admin/upload`, multipart `file` + `kind=image|file`) go to R2; product file delivery uses short-lived S3 presigned URLs or `/api/download/[token]` signed tokens.

---

## Email, Turnstile, AI, n8n (optional)

- **Email:** `RESEND_API_KEY` or `BREVO_API_KEY` + `EMAIL_FROM`. With neither, emails are printed to the server log (handy in dev). Order confirmation, download link, booking confirmation, admin notifications are sent from `lib/email.ts`.
- **Turnstile:** set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`; the checkout/lead/booking forms render the widget and the server verifies the token via `siteverify`. Empty = skipped.
- **AI fallback:** `AI_PROVIDER=gemini|groq|openrouter|nvidia` + the matching key (can also be set encrypted in Admin → Settings → AI). `ai_reply` nodes fall back to their configured static text on error/timeout. `AI_MODEL` and `AI_MAX_TOKENS` tune it.
- **n8n:** free self-hosted via `docker compose --profile n8n up -d`. Flow `webhook` nodes call your n8n webhook with `X-CreatorFlow-Signature` HMAC; n8n can call back into `/api/webhooks/n8n` (signed with the shared secret from Settings/env) with actions `send_dm`, `capture_lead`, `add_tag`.

---

## Deployment

### Option A — Docker Compose (recommended self-host)
```bash
cp .env.example .env
# edit .env: domain, brand, secrets, admin email/password, Meta/optional keys
docker compose up -d --build
docker compose exec app npm run db:seed     # first boot only (or RUN_SEED=true once)
```
Starts `app` (port 3000), `db` (Postgres 17), `cron` (curl loop hitting `/api/cron/process-queue` every 60s), and optionally `n8n` (`--profile n8n`). Put a reverse proxy (Caddy, Nginx, Cloudflare Tunnel) with HTTPS in front. `NEXT_PUBLIC_SITE_URL` must be the public HTTPS URL.

### Option B — Vercel
1. Push the repo to GitHub, import in Vercel.
2. Add a serverless Postgres (Neon/Supabase) and set `DATABASE_URL`, `DB_DRIVER=postgres`, all secrets and Meta/optional keys.
3. Add a Cron Job in `vercel.json` or Vercel dashboard: `GET /api/cron/process-queue` with header `Authorization: Bearer <CRON_SECRET>` every minute (Hobby plan allows daily cron only — use an external free cron like cron-job.org for minute-level queue processing, or Vercel Pro).
4. Build command `npm run build`; set `NEXT_PUBLIC_SITE_URL` to the production domain.

### Option C — Cloudflare Pages / Workers (free)
See [`docs/cloudflare.md`](./docs/cloudflare.md) and the [guide's Cloudflare section](https://artraw-tech.github.io/creatorflow/guide.html#cloudflare) for step-by-step instructions. Two practical paths:

1. **Cloudflare Tunnel + Docker Compose (simplest, fully free)** — run the Compose stack on any always-on machine and expose it through a free Cloudflare Tunnel for TLS, DDoS protection and your domain.
2. **Cloudflare Workers via OpenNext + external Postgres** — deploy the Next.js app with `@opennextjs/cloudflare`, using Neon/Supabase for Postgres and optional R2 for uploads; trigger `/api/cron/process-queue` with Cloudflare Cron Triggers.

The static website in [`website/`](./website) can be hosted on Cloudflare Pages or GitHub Pages.

### Option D — Any Node VPS (free tier / Oracle Always Free / Fly.io / Railway)
```bash
npm ci && npm run build
NODE_ENV=production npm run db:migrate
NODE_ENV=production npm start
```
Use systemd or a process manager; set `output: "standalone"` (`NEXT_OUTPUT=standalone`) for a minimal runtime.

---

## Free-tier hosting gotchas

### Supabase pause prevention
Free Supabase projects pause after ~7 days of inactivity. Keep it awake with a free cron (cron-job.org, GitHub Actions schedule, or Upstash QStash) hitting a lightweight query endpoint/POST to Supabase REST every few days. The same cron can hit `/api/cron/process-queue` every minute so delayed DM nodes and retries run even without webhook traffic.

Example GitHub Actions schedule (`.github/workflows/keepalive.yml`):
```yaml
on:
  schedule:
    - cron: "*/10 * * * *"
jobs:
  ping:
    runs-on: ubuntu-latest
    steps:
      - run: curl -fsS -H "apikey: ${{ secrets.SUPABASE_ANON_KEY }}" "${{ secrets.SUPABASE_URL }}/rest/v1/" > /dev/null
      - run: curl -fsS -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}" "${{ secrets.SITE_URL }}/api/cron/process-queue" > /dev/null
```

### Queue processing
Serverless hosts may kill background `after()` tasks. Always configure `/api/cron/process-queue` to run every 60 seconds (Docker `cron` service does this automatically).

### Terms & Data Deletion
Keep `/privacy`, `/terms`, `/data-deletion`, and `/api/webhooks/meta-data-deletion` publicly reachable over HTTPS before submitting for Meta App Review.

---

## Testing

```bash
npm test        # Vitest: 7 suites, 90 tests
npm run typecheck
```

Covered:
- `tests/signature.test.ts` — Meta `X-Hub-Signature-256` HMAC over raw bodies, subscription verify, generic signed headers (n8n).
- `tests/matcher.test.ts` — normalization, `contains/exact/starts_with/regex/any`, safe-regex ReDoS rejection, per-user cooldown windows, self-echo filtering.
- `tests/upi.test.ts` — `upi://pay` URI construction, amount formatting, VPA/UTR validation, note limits, WhatsApp helpers.
- `tests/crypto.test.ts` — AES-256-GCM round-trip, tamper rejection, wrong key, scrypt password hashing/policy, signed tokens, HMAC helpers.
- `tests/flows.test.ts` — template validity, `validateFlow` errors/warnings (Meta limits, branches, cycles, reachable nodes), dry-run simulator paths (keyword match, fallback, lead capture valid/invalid, follow gate skip), template variable rendering/truncation.
- `tests/booking.test.ts` — slot generation in `Asia/Kolkata` → UTC, min notice, blackout dates, buffers, cancelled bookings, week rollover, meeting URL fallback.
- `tests/downloads.test.ts` — signed download tokens, expiry, tamper and rotation rejection.

---

## Security model

- **Admin auth:** scrypt (`N=16384, r=8, p=1`, 64-byte key, per-user salt) + HS256 JWT in an httpOnly, SameSite=Lax, Secure (in production) cookie `cf_session`. Edge middleware (`proxy.ts`) verifies the JWT for every `/admin/*` route; layouts and API routes re-check the session server-side (`requireAdminProfile`). Login is rate-limited.
- **Encryption at rest:** `ENCRYPTION_KEY` (32 bytes) → AES-256-GCM with random 12-byte IV; format `v1.<iv>.<tag>.<ciphertext>` (base64url). Used for Instagram access tokens, manual AI keys, product delivery payloads. Secrets are never sent back to the browser — settings API returns only `secretsSet` booleans.
- **Webhooks:** Meta raw-body HMAC; n8n/payment HMAC; data deletion `signed_request` verification; all verified with constant-time comparisons.
- **Idempotency:** webhook events have a unique dedupe key; order approval and download/job transitions are conditional updates.
- **Outbound webhooks:** SSRF protection blocks localhost/private IP ranges unless `ALLOW_PRIVATE_WEBHOOKS=true`.
- **Headers:** CSP (allows only self + Cloudflare Turnstile / YouTube / Vimeo / Cal.com frames), `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` / `frame-ancestors 'self'`, `Permissions-Policy` in `next.config.ts`.
- **Bot protection:** optional Cloudflare Turnstile on public forms.
- **Rate limiting:** in-memory sliding-window limits on login, public checkout/lead/booking/deletion endpoints (per IP / key).
- **Downloads:** signed (`HMAC-SHA256` via `DOWNLOAD_SIGNING_SECRET`), time-limited, bound to order + jti that must match `orders.download_token`.
- **Input validation:** every API route validates JSON with Zod; URLs sanitized (`safeHttpUrl`); UPI/UTR formats enforced.
- **Meta compliance:** official Graph API only; 24h window handling; no scraping or credential collection.

---

## Project structure

```
app/
  (public pages) page.tsx, u/[username], store, checkout, orders, book, download, go, privacy, terms, data-deletion
  admin/login, admin/(dashboard)/{page,bio,store,automations,automations/[id],inbox,leads,bookings,links,settings}
  api/
    leads, checkout, checkout/utr, bookings, bookings/slots, orders/lookup, track, data-deletion/request, download/[token]
    webhooks/*          instagram, payment, n8n, meta-data-deletion
    auth/*              login, logout, instagram/start, instagram/callback
    cron/process-queue
    admin/*             authenticated admin APIs
components/
  ui/* (shadcn-style primitives)  bio/*  public/*  site/*  admin/* (BioBuilder, StoreManager, FlowBuilder, AutomationsManager, SettingsForm, InboxView, LeadsTable, BookingsManager, LinksManager, DashboardCharts…)
lib/
  automation/ (engine, matcher, processor, signature, simulator, template, types, default-flow)
  instagram/ (api, oauth, webhook)
  payments/ (index, razorpay, cashfree)
  auth/ (password, session, guard)
  data/ (profile, bio, products, orders, leads, bookings, links, automations, settings, analytics, bio-view)
  db/ (index, schema)
  crypto.ts, upi.ts, downloads.ts, booking.ts, email.ts, storage.ts, ai.ts, n8n.ts, settings.ts, theme.ts, domain.ts, safe.ts, rate-limit.ts, turnstile.ts, validation/schemas.ts, config.ts, utils.ts
drizzle/               SQL migrations
scripts/               load-env, migrate, seed, create-admin, generate-keys, publish-site.sh (website/ → gh-pages)
tests/                 Vitest suites
docs/                  deployment guides (Cloudflare, etc.)
website/               static marketing site + plain-language guide (GitHub Pages / Cloudflare)
wrangler.jsonc         Cloudflare Worker config: serves website/ as static assets
```

---

## Troubleshooting

- **`Cannot find native binding` / SWC errors on Termux:** use `npm run dev` / `npm run build` (they add `--webpack` and rely on `@next/swc-wasm-nodejs`). Avoid `npx next`.
- **Database missing / empty page:** run `npm run db:setup`. For Docker, wait for `db` healthcheck, then run `docker compose exec app npm run db:seed`.
- **Instagram connect fails:** confirm `META_APP_ID`, `META_APP_SECRET`, `META_GRAPH_API_VERSION`, the exact redirect URI in the Meta app, and that `NEXT_PUBLIC_SITE_URL` is your public HTTPS URL. Error messages appear as `?ig_error=...` on `/admin/settings`.
- **Webhook verification fails in Meta:** `META_WEBHOOK_VERIFY_TOKEN` must match exactly; restart the server after changing env, or save the token in Admin → Settings. Callback URL must be HTTPS.
- **No DMs are sent:** check the IG account is active in Settings, the automation is `active`, a keyword matched (use the dry-run simulator), the user is within the 24h window, and `/api/cron/process-queue` is running with the correct `CRON_SECRET`.
- **Uploads return 503:** configure R2 env vars, or use external URLs.
- **Build fails on a low-memory machine:** set `NODE_OPTIONS=--max-old-space-size=1024`.

---

## License

MIT. Built with free and open-source tools only.
