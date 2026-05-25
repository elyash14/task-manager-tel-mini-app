# syntax=docker/dockerfile:1
# Production image for Coolify / any Docker host. Requires Postgres and env at runtime.
# Next.js "standalone" output already traces @prisma/client + engines under .next/standalone — do not overlay node_modules from the builder root.

FROM node:20-bookworm-slim AS base

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

WORKDIR /app
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates curl \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable

FROM base AS deps

COPY package.json pnpm-lock.yaml ./

RUN pnpm install --frozen-lockfile

FROM base AS builder

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1

# NEXT_PUBLIC_* used in client code must be set for this build (Coolify “Build variables”)
RUN pnpm prisma generate \
  && pnpm build

FROM base AS runner

ENV NODE_ENV=production \
  NEXT_TELEMETRY_DISABLED=1

WORKDIR /app

RUN groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs --create-home --home-dir /home/nextjs nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# One-shot Telegram menu + webhook from Coolify/exec (no pnpm — production image has no repo)
COPY scripts/container-bot-setup.sh /usr/local/bin/telegram-bot-setup
RUN chmod 755 /usr/local/bin/telegram-bot-setup

# Prisma migrations (schema + CLI — keep prisma@ version aligned with package.json)
COPY prisma ./prisma
COPY scripts/container-migrate-deploy.sh /usr/local/bin/db-migrate-deploy
RUN chmod 755 /usr/local/bin/db-migrate-deploy \
  && npm install -g prisma@6.19.3

USER nextjs
ENV HOME=/home/nextjs

EXPOSE 3000

ENV HOSTNAME="0.0.0.0" \
    PORT=3000

CMD ["node", "server.js"]
