#!/bin/sh
# Starts the CreatorFlow container.
#   RUN_MIGRATIONS=true  (default) applies pending Drizzle SQL migrations first.
#   RUN_SEED=true        (optional) seeds the creator profile + demo data.
set -e

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  echo "[entrypoint] applying database migrations…"
  npm run db:migrate
fi

if [ "${RUN_SEED:-false}" = "true" ]; then
  echo "[entrypoint] seeding database…"
  npm run db:seed
fi

exec "$@"
