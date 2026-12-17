# syntax=docker/dockerfile:1.7
# ============================================================================
# CreatorFlow — production container image
# Multi-stage build on Debian slim (Node 22 LTS). Uses the full Next.js server
# (`next start`) plus the migration/seed scripts so one image can run both.
# ============================================================================

ARG NODE_VERSION=22-bookworm-slim

# ---------------------------------------------------------------------------
# 1. Dependencies (cached unless package files change)
# ---------------------------------------------------------------------------
FROM node:${NODE_VERSION} AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
# `npm ci` installs the Linux native SWC binary for this platform automatically.
RUN npm ci --no-audit --no-fund

# ---------------------------------------------------------------------------
# 2. Build the Next.js app
# ---------------------------------------------------------------------------
FROM node:${NODE_VERSION} AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production

# Public values are inlined into client bundles at build time.
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=""
ENV NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL} \
    NEXT_PUBLIC_TURNSTILE_SITE_KEY=${NEXT_PUBLIC_TURNSTILE_SITE_KEY} \
    AUTH_SECRET=build-time-placeholder-auth-secret-change-me-32chars \
    ENCRYPTION_KEY=0000000000000000000000000000000000000000000000000000000000000000 \
    DOWNLOAD_SIGNING_SECRET=build-time-placeholder-download-secret-change-me \
    CRON_SECRET=build-time-placeholder-cron-secret-change-me

COPY --from=deps /app/node_modules ./node_modules
COPY . .

RUN npm run build

# ---------------------------------------------------------------------------
# 3. Runtime image
# ---------------------------------------------------------------------------
FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000

# Run as an unprivileged user. /app/.data is writable for the optional PGlite driver.
RUN groupadd --system --gid 1001 creatorflow \
    && useradd --system --uid 1001 --create-home --gid creatorflow creatorflow \
    && mkdir -p /app/.data \
    && chown -R creatorflow:creatorflow /app

COPY --from=builder --chown=creatorflow:creatorflow /app/package.json /app/package-lock.json ./
COPY --from=builder --chown=creatorflow:creatorflow /app/node_modules ./node_modules
COPY --from=builder --chown=creatorflow:creatorflow /app/.next ./.next
COPY --from=builder --chown=creatorflow:creatorflow /app/public ./public
COPY --from=builder --chown=creatorflow:creatorflow /app/next.config.ts /app/tsconfig.json /app/postcss.config.mjs ./
COPY --from=builder --chown=creatorflow:creatorflow /app/drizzle ./drizzle
COPY --from=builder --chown=creatorflow:creatorflow /app/scripts ./scripts
COPY --from=builder --chown=creatorflow:creatorflow /app/lib ./lib
COPY --from=builder --chown=creatorflow:creatorflow /app/docker-entrypoint.sh ./docker-entrypoint.sh

RUN chmod +x /app/docker-entrypoint.sh

USER creatorflow
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["npm", "run", "start"]
