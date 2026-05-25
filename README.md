# Telegram Mini App — Task Manager

Next.js App Router frontend + Route Handlers, PostgreSQL (Prisma), and a [Grammy](https://grammy.dev/) bot for Telegram group notifications.

## Prerequisites

- Node 20+
- [pnpm](https://pnpm.io/)
- Docker (optional) for local Postgres via [`devops/docker-compose.yml`](devops/docker-compose.yml)

## Local setup

### 1. Database

Start Postgres:

```bash
docker compose -f devops/docker-compose.yml up -d
```

Example `DATABASE_URL` (Docker maps host port **2332**):

```
DATABASE_URL=postgresql://taskmanager:taskmanager@localhost:2332/taskmanager
```

Put secrets in `.env.local`. Prisma CLI does not load `.env.local` by default; use root `.env` or:

```bash
pnpm db:migrate
```

(`db:migrate` runs `dotenv -e .env.local -- prisma migrate dev`.)

### 2. Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `BOT_TOKEN` | Yes (prod) | From [@BotFather](https://t.me/BotFather) |
| `TELEGRAM_GROUP_ID` | For group posts | e.g. `-100…` (supergroup) |
| `TELEGRAM_TOPIC_ID` | Optional | Forum **tab/topic** id — all `notifyGroup` messages go to that topic only (see below) |
| `TELEGRAM_STORAGE_CHAT_ID` | For attachments | Chat ID where the bot uploads files as documents |
| `NEXT_PUBLIC_APP_URL` | Deploy | Public app URL |
| `CRON_SECRET` | **Production cron** | Long random secret; cron route requires `Authorization: Bearer <CRON_SECRET>` in production. Set the same value in Vercel project env so [Vercel Cron](https://vercel.com/docs/cron-jobs) can authenticate. |
| `TELEGRAM_WEBHOOK_SECRET` | Recommended | Passed to Telegram `setWebhook` as `secret_token`; webhook handler checks `x-telegram-bot-api-secret-token`. |
| `DEV_BYPASS_AUTH` | Dev only | If `true`: use a **mock user** only when `initData` is missing or invalid (e.g. desktop browser). Valid Telegram `initData` still authenticates your **real user** (needs **`BOT_TOKEN`**) so Members matches Telegram. Never enable in production. |

### 3. Install and migrate

```bash
pnpm install
pnpm db:migrate
pnpm dev
```

Open the dev URL from your `package.json` (default here is **port 4000** — e.g. [http://localhost:4000](http://localhost:4000)). For local Kanban/API testing without opening Telegram, use `DEV_BYPASS_AUTH=true` in `.env.local`.

## Testing the app locally

### Why you might see `401` and `members.map is not a function`

APIs require auth via `x-telegram-init-data` plus a valid HMAC (needs `BOT_TOKEN` in env), or [`DEV_BYPASS_AUTH=true`](lib/auth.ts) for a mock user. In a normal desktop browser, **`initData` is empty**, so without the bypass you get **401** — and any code that treats the error JSON as a member list breaks unless it checks `Array.isArray` (the drawer is fixed to default to `[]` on non-array responses).

### Recommended: quick local flow (no Telegram client)

1. **Postgres** running and `DATABASE_URL` in `.env.local` (see [Local setup](#local-setup)).
2. In **`.env.local`** add:
   - `DEV_BYPASS_AUTH=true`
   - `BOT_TOKEN=` *optional for this mode* — HMAC is skipped when bypass is on, but set a real token if you want to test initData validation elsewhere.
3. `pnpm db:migrate` then `pnpm dev`.
4. Open **http://localhost:4000** (or the port in your `dev` script).
5. Create tasks, drag columns, open the drawer, filters, **Members**, **Notify group** — all should load without 401.

### Testing with a real Telegram Mini App

1. Set **`BOT_TOKEN`** (and keep **`DEV_BYPASS_AUTH` unset or `false`**).
2. Deploy or use a tunnel (e.g. ngrok) so Telegram can open your HTTPS Mini App URL.
3. Open the app **from Telegram** so `window.Telegram.WebApp.initData` is populated.

4. Prefer **`pnpm preview:tunnel`** (production server on port 4000) while using ngrok — see [WebSocket / HMR errors through ngrok](#websocket--hmr-errors-through-ngrok-free) below.

### WebSocket / HMR errors through ngrok (free)

Console errors like **`WebSocket connection to …/_next/webpack-hmr failed`** come from Next.js **development** hot-reload (`next dev`). The client opens `wss://…/_next/webpack-hmr`; **ngrok’s free HTTPS endpoint** often replies with HTML (browser warning interstitial or a non-upgrade response) instead of a proper WebSocket handshake → **“bad response from the server”.**

- **Impact:** Usually **live reload stops working** through the tunnel. The Mini App itself may still load over normal HTTPS; if something else breaks, switching off dev HMR confirms it isn’t HMR-specific.

- **Fix (recommended):** tunnel against a **production** server (**no webpack-hmr websocket**):

```bash
pnpm build
pnpm preview:tunnel   # same port as dev (4000) for ngrok: ngrok http 4000
```

- **Alternatives:** use **Cloudflare Tunnel** (fewer quirks with WS), ngrok **paid**/reserved domain without the warning page, or ignore the errors if everything works and you only need a quick Telegram smoke test without hot reload.

### Mini App stuck on “Loading…”

1. **Reload** after deploy/tunnel URL changes (Telegram caches aggressively).
2. **Remote debug the WebView**: macOS → connect iPhone; Safari → Develop → your device → Telegram; open the **Console** and look for red errors (often a thrown `WebApp` call used to block startup before a `try/finally` fix in `TelegramProvider`).
3. **`BOT_TOKEN` must match this bot** — without it, [`validateInitData`](lib/auth.ts) fails and APIs return 401 (you should see an error banner **after** loading, not endless loading).
4. Confirm the Mini App URL is **HTTPS** and returns **200** (tunnel + `pnpm dev` running).
5. **`initData`**: if the screen loads but tasks say unauthorized, `initData` is empty or stale; open only via the bot’s menu / Mini App button, not pasted raw URL in an external browser.

### Optional checks

| Check | How |
|-------|-----|
| Group notifications | Set `TELEGRAM_GROUP_ID`; create/complete/assign tasks |
| Attachments | Set `TELEGRAM_STORAGE_CHAT_ID` |
| Cron / overdue | `GET /api/cron/reminders` with `Authorization: Bearer $CRON_SECRET` (in production `CRON_SECRET` is required) |
| Webhook | `POST /api/webhook` with `TELEGRAM_WEBHOOK_SECRET` header if configured |

## Telegram Mini App

1. Create a bot with BotFather, get `BOT_TOKEN`.
2. Register the Mini App URL (Mini App URL = your deployed `https://…` root).
### Notifications in a specific group tab (forum topic)

If your group uses **Topics** (multiple tabs), set **`TELEGRAM_TOPIC_ID`** to the topic’s numeric id. The app passes it to Telegram as `message_thread_id` on every group notification (tasks, manual notify, overdue cron).

**Find the topic id:**

1. Post any message in the **tab** where you want notifications.
2. Call `https://api.telegram.org/bot<TOKEN>/getUpdates` and find that message.
3. Use the **`message_thread_id`** field (positive integer, e.g. `42`) as `TELEGRAM_TOPIC_ID`.

The bot must be in the group and able to post in that topic. **`TELEGRAM_GROUP_ID`** stays the group’s chat id (`-100…`); **`TELEGRAM_TOPIC_ID`** picks the tab inside it.

3. Add the bot to your group if you want **group notifications** (`TELEGRAM_GROUP_ID`). **Members** lists whoever is stored in Postgres: opening the Kanban (**GET /api/tasks**), visiting **Members** (**GET /api/members**), creating tasks (**POST /api/tasks**), or [`/api/webhook`](app/api/webhook/route.ts) updates (`message` / `chat_member`). The list **grows when people actually use the app or hit the webhook** — Telegram does not hand you the full roster without admin-style APIs.


## Bot webhook

Point Telegram updates at your deployment:

```
POST https://api.telegram.org/bot<TOKEN>/setWebhook
Body: {
  "url": "https://your-app.vercel.app/api/webhook",
  "secret_token": "<same as TELEGRAM_WEBHOOK_SECRET>"
}
```

## Scheduled overdue reminders

- [`app/api/cron/reminders/route.ts`](app/api/cron/reminders/route.ts) notifies the group about overdue tasks.
- [`vercel.json`](vercel.json) declares a daily cron (09:00 UTC). Adjust the schedule if needed.
- In production **set `CRON_SECRET`** so only authenticated callers can hit the endpoint.

## Project layout

| Path | Purpose |
|------|---------|
| `app/page.tsx` | Kanban board |
| `app/members/page.tsx` | Member list |
| `app/api/tasks/*` | Tasks CRUD + filters |
| `app/api/webhook/route.ts` | Telegram updates (user upserts) |
| `lib/auth.ts` | `initData` HMAC (`x-telegram-init-data`) |

## Scripts

```bash
pnpm dev             # Next.js dev (HMR WebSocket often fails through free ngrok)
pnpm build           # Production build
pnpm preview:tunnel  # Production server on :4000 — use with ngrok for Telegram Mini App testing
pnpm db:migrate      # Prisma migrate dev (loads .env.local via dotenv-cli)
```
