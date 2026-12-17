# Deploying CreatorFlow on Cloudflare (free tier)

CreatorFlow is a standard Next.js 16 Node.js app (App Router, route handlers, `pg` / PGlite). There are two practical ways to run the app free or nearly free with Cloudflare in front — and a separate zero-cost way to host the static website + guide.

## Option 0 — Static website (marketing site + guide) on Cloudflare

The static site lives in [`website/`](../website) and the repo root [`wrangler.jsonc`](../wrangler.jsonc) publishes it as a **static-assets-only Worker** (no server code, no database, no env vars).

### A. Workers → Connect to Git (Workers Builds)
1. Cloudflare Dashboard → **Workers & Pages → Create → Workers → Connect to Git** → pick `artraw-tech/creatorflow`.
2. Worker name: **`creatorflow`** (it must match `"name"` in `wrangler.jsonc`; change the config if you pick another name).
3. Build settings:
   - **Build command:** leave **empty** (do *not* use `npm run build` or OpenNext — that builds the full Next.js app, which needs Postgres + secrets).
   - **Deploy command:** `npx wrangler deploy`
   - **Root directory:** leave empty (repo root).
4. Save and deploy. Every push to `main` re-deploys automatically. The site goes live at `https://creatorflow.<your-subdomain>.workers.dev/`.

### B. Cloudflare Pages → Connect to Git
1. **Workers & Pages → Create → Pages → Connect to Git** → pick the repo.
2. Framework preset: **None** · Build command: **empty** · Build output directory: **`website`**.
3. Save and deploy (live at `https://<project>.pages.dev/`).

> Why the error page "This page couldn't load / A server error occurred"? That happens when a Worker is deployed with the Next.js app build but without `DATABASE_URL`, `AUTH_SECRET`, etc. For the static site use Option 0 above; for the full app use Option 1 or Option 2.

## Option 1 — Cloudflare Tunnel to the Docker stack (simplest, fully free)

Run the Docker Compose stack on any always-on machine (home server, Raspberry Pi, Oracle Always Free VM, Fly.io) and expose it with a free Cloudflare Tunnel. You get Cloudflare TLS, DDoS protection, WAF, and your domain without opening ports.

1. In the Cloudflare dashboard → **Zero Trust → Networks → Tunnels → Create a tunnel** (cloudflared).
2. Add a Public Hostname: `yourdomain.com` → `http://app:3000` (if cloudflared runs in the same Docker network) or `http://localhost:3000`.
3. Set `NEXT_PUBLIC_SITE_URL=https://yourdomain.com` in `.env` and restart:
   ```bash
   docker compose up -d --build
   docker compose exec app npm run db:seed    # first boot
   ```
4. Meta OAuth redirect URI: `https://yourdomain.com/api/auth/instagram/callback`
   Meta webhook URL: `https://yourdomain.com/api/webhooks/instagram`
   Data deletion callback: `https://yourdomain.com/api/webhooks/meta-data-deletion`
5. The bundled `cron` service already calls `/api/cron/process-queue` every 60 seconds inside the Compose network.

## Option 2 — Cloudflare Workers via OpenNext with an external Postgres

Next.js 16 can be deployed to Cloudflare Workers with the OpenNext adapter, which supports Node.js runtime APIs and the App Router. Use a free serverless Postgres (Neon, Supabase) because the Worker runtime cannot host PGlite's filesystem database.

```bash
npm install -D @opennextjs/cloudflare wrangler
```

Create `wrangler.app.jsonc` (keep the root `wrangler.jsonc` for the static website — do not overwrite it):

```jsonc
{
  "name": "creatorflow-app",
  "main": ".open-next/worker.js",
  "compatibility_date": "2026-03-01",
  "compatibility_flags": ["nodejs_compat"],
  "assets": { "directory": ".open-next/assets", "binding": "ASSETS" },
  "observability": { "enabled": true }
}
```

Add `open-next.config.ts`:

```ts
import { defineCloudflareConfig } from "@opennextjs/cloudflare";
export default defineCloudflareConfig();
```

Build and deploy:

```bash
npx opennextjs-cloudflare build
npx wrangler deploy -c wrangler.app.jsonc
```

For Workers Builds (Connect to Git) on the full app: set **Build command** to `npx opennextjs-cloudflare build` and **Deploy command** to `npx wrangler deploy -c wrangler.app.jsonc`.

Notes:

- Set all environment variables as **Workers secrets/vars** (`wrangler secret put AUTH_SECRET`, etc.) or in the Cloudflare dashboard. Set `DB_DRIVER=postgres` and `DATABASE_URL=postgres://...`.
- The project's `proxy.ts` edge middleware only uses `jose` + Web Crypto — compatible with the Workers runtime.
- Run migrations once against the external Postgres (`npm run db:migrate` locally with `DATABASE_URL` pointing at it).
- **Windows caveat:** the Cloudflare Workers runtime has a 30-second waitUntil limit after the response; webhook ingest is designed to ACK fast, but configure a Cloudflare **Cron Trigger** (or external cron-job.org / GitHub Actions) to call `https://yourdomain.com/api/cron/process-queue` with `Authorization: Bearer <CRON_SECRET>` every minute.
- R2: Cloudflare R2 works natively (S3 API) — set `R2_ACCOUNT_ID`, keys, bucket and optional `R2_PUBLIC_BASE_URL`. 10 GB storage + free egress via `r2.dev`.
- Turnstile works out of the box (allowed in the CSP).

## Cloudflare R2 free setup

1. Dashboard → **R2 Object Storage** → **Create bucket** (`creatorflow`).
2. **Manage R2 API Tokens** → Create API token → Object Read & Write → copy Account ID, Access Key ID, Secret Access Key.
3. Add to env:
   ```
   R2_ACCOUNT_ID=...
   R2_ACCESS_KEY_ID=...
   R2_SECRET_ACCESS_KEY=...
   R2_BUCKET=creatorflow
   R2_PUBLIC_BASE_URL=https://pub-xxxxxxxx.r2.dev   # optional
   ```
4. For downloads, keep the bucket private and let CreatorFlow generate presigned URLs (`lib/storage.ts`); for public images, enable the `r2.dev` subdomain or a custom domain and set `R2_PUBLIC_BASE_URL`.

## Cloudflare Turnstile (free)

1. Dashboard → **Turnstile** → Add widget for your domain.
2. Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.
3. Rebuild (the site key is inlined into the client bundle at build time). Empty keys disable the widget and server verification.

## Keepalive / cron tips

- Free Workers cron triggers and GitHub Actions schedules can hit `https://yourdomain.com/api/cron/process-queue` every minute.
- If you use **Supabase** free Postgres, keep the project awake with a periodic request (see README → Free-tier hosting gotchas).
