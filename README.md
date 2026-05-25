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
| `TELEGRAM_GROUP_ID` | For group posts | e.g. `-100…` (supergroup with topics) |
| `TELEGRAM_NOTIF_THREAD_ID` | Optional | Forum tab for **task notifications** (`message_thread_id`) |
| `TELEGRAM_ATTACHED_THREAD_ID` | Optional | Forum tab where **file uploads** are posted as documents |
| `TELEGRAM_STORAGE_CHAT_ID` | Legacy fallback | Used for attachments only if `TELEGRAM_GROUP_ID` is unset |
| `NEXT_PUBLIC_APP_URL` | **Required for group open button** | HTTPS URL of the Mini App (ngrok / Vercel) — same URL as in BotFather |
| `CRON_SECRET` | **Production cron** | Long random secret; cron route requires `Authorization: Bearer <CRON_SECRET>` in production. Set the same value in Vercel project env so [Vercel Cron](https://vercel.com/docs/cron-jobs) can authenticate. |
| `TELEGRAM_WEBHOOK_SECRET` | Recommended | Passed to Telegram `setWebhook` as `secret_token`; webhook handler checks `x-telegram-bot-api-secret-token`. |
| `TELEGRAM_MINI_APP_SHORT_NAME` | If no main Mini App | BotFather Mini App short name → group button uses `https://t.me/<bot>/<short_name>` |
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
| Group notifications | `TELEGRAM_GROUP_ID` + optional `TELEGRAM_NOTIF_THREAD_ID` |
| Attachments in group tab | `TELEGRAM_GROUP_ID` + `TELEGRAM_ATTACHED_THREAD_ID` |
| @mentions | Type `@username` in title, description, or comments; user gets a **DM** if they exist in DB with that username |
| Avatars | Cached from Mini App `photo_url` or bot `getUserProfilePhotos` |
| Cron / overdue | `GET /api/cron/reminders` with `Authorization: Bearer $CRON_SECRET` (in production `CRON_SECRET` is required) |
| Webhook | `POST /api/webhook` with `TELEGRAM_WEBHOOK_SECRET` header if configured |

## Telegram Mini App

1. Create a bot with BotFather, get `BOT_TOKEN`.
2. Register the Mini App URL in BotFather (`/newapp` or Menu Button) — must match **`NEXT_PUBLIC_APP_URL`** (HTTPS, no trailing slash).

### Open the app from your group

1. Set **`NEXT_PUBLIC_APP_URL`** to your public HTTPS app URL (e.g. ngrok URL while developing).
2. Register the [bot webhook](#bot-webhook) so commands work.
3. Run menu setup (server must be running on port 4000):

   ```bash
   pnpm bot:setup
   ```

   This sets the bot’s **Menu button** (“📋 Tasks”), registers `/tasks` and `/start` command hints, and **registers the webhook** at `{NEXT_PUBLIC_APP_URL}/api/webhook` (required for `/tasks` in groups).

4. Add the bot to the group. When it joins, it posts a message with an **Open Task Manager** button.
5. Anytime in the group, members can send:
   - `/tasks`
   - `/start`
   - `/app` or `/board`

   The bot replies with an **Open Task Manager** button. In **groups**, Telegram only allows a `t.me/<bot>?startapp` link button (not `web_app` inline buttons). In **private chat** with the bot, the reply uses a Web App button.

Optional: set `TELEGRAM_BOT_USERNAME` if `ctx.me` is unavailable; otherwise the bot username from the API is used for group links.

Optional: BotFather **direct link** `https://t.me/<bot_username>?startapp` (if you configured a Mini App short name).

If the webhook was failing with `BUTTON_TYPE_INVALID`, clear pending updates after deploying:

```bash
curl "https://api.telegram.org/bot<TOKEN>/deleteWebhook?drop_pending_updates=true"
# then re-register webhook (pnpm bot:setup or your setWebhook flow)
```

### Forum topics (group tabs)

If your group uses **Topics**, set two optional thread ids (same `message_thread_id` from `getUpdates`):

| Env | Purpose |
|-----|---------|
| `TELEGRAM_NOTIF_THREAD_ID` | Task created/updated/deleted, manual notify, overdue cron |
| `TELEGRAM_ATTACHED_THREAD_ID` | Files uploaded from the Mini App |

**Find a thread id:** post in that tab → `getUpdates` → copy **`message_thread_id`** for that message.

`TELEGRAM_TOPIC_ID` is still accepted as an alias for `TELEGRAM_NOTIF_THREAD_ID`.

The bot must be in the group and allowed to post in those topics.

3. Add the bot to your group if you want **group notifications** (`TELEGRAM_GROUP_ID`). **Members** lists whoever is stored in Postgres: opening the Kanban (**GET /api/tasks**), visiting **Members** (**GET /api/members**), creating tasks (**POST /api/tasks**), or [`/api/webhook`](app/api/webhook/route.ts) updates (`message` / `chat_member`). The list **grows when people actually use the app or hit the webhook** — Telegram does not hand you the full roster without admin-style APIs.


## Bot webhook

**`pnpm bot:setup` registers the webhook automatically** using `NEXT_PUBLIC_APP_URL` + `/api/webhook`. If `/tasks` does nothing, run `getWebhookInfo` — when `"url":""`, the bot never receives updates.

Manual alternative:

```
POST https://api.telegram.org/bot<TOKEN>/setWebhook
Body: {
  "url": "https://your-app.vercel.app/api/webhook",
  "secret_token": "<same as TELEGRAM_WEBHOOK_SECRET>",
  "allowed_updates": ["message", "chat_member", "my_chat_member"],
  "drop_pending_updates": true
}
```

`my_chat_member` is required so the bot can greet the group when added; `message` handles `/tasks` and user sync. In groups use **`/tasks@YourBotUsername`** (command is `/tasks`, not `/stasks`).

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
| `lib/bot-handlers.ts` | `/tasks`, `/start`, group join → Web App button |
| `app/api/bot/setup/route.ts` | Configure menu button + command list |

## Scripts

```bash
pnpm dev             # Next.js dev (HMR WebSocket often fails through free ngrok)
pnpm build           # Production build
pnpm preview:tunnel  # Production server on :4000 — use with ngrok for Telegram Mini App testing
pnpm db:migrate      # Prisma migrate dev (loads .env.local via dotenv-cli)
pnpm bot:setup       # Menu button + commands + webhook (needs CRON_SECRET, server on :4000)
```
