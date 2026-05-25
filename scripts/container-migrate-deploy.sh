#!/usr/bin/env sh
# Production/Coolify: applies pending migrations (no pnpm, no dotenv-cli).
set -eu

: "${DATABASE_URL:?DATABASE_URL is required}"

cd /app
exec prisma migrate deploy
