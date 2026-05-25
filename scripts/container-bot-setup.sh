#!/usr/bin/env sh
# For production Docker/Coolify: no pnpm/Corepack — calls the already-running Next server.
set -eu

PORT="${PORT:-3000}"
SECRET="${CRON_SECRET:?CRON_SECRET is required (same as cron route Bearer token)}"

exec curl -sS -w "\nHTTP %{http_code}\n" \
  -X POST "http://127.0.0.1:${PORT}/api/bot/setup" \
  -H "Authorization: Bearer ${SECRET}"
