#!/usr/bin/env sh
set -eu

# Prefer absolute base URL when calling a remote deploy:
#   BOT_SETUP_BASE_URL=https://tasks.example.com pnpm bot:setup
#
# Else hit local Next.js: Docker/Coolify default PORT is usually 3000; local dev defaults to 4000.
if [ -n "${BOT_SETUP_BASE_URL:-}" ]; then
  BASE="$BOT_SETUP_BASE_URL"
elif [ -f /.dockerenv ]; then
  PORT="${PORT:-3000}"
  BASE="http://127.0.0.1:${PORT}"
else
  PORT="${PORT:-4000}"
  BASE="http://127.0.0.1:${PORT}"
fi

curl -sS -X POST "${BASE}/api/bot/setup" \
  -H "Authorization: Bearer ${CRON_SECRET:?CRON_SECRET is not set}"
