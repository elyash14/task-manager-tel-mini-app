#!/usr/bin/env sh
set -eu
curl -sS -X POST "http://localhost:4000/api/bot/setup" \
  -H "Authorization: Bearer ${CRON_SECRET:?CRON_SECRET is not set}"
