# Telegram Mini App — Task Manager

Next.js App Router frontend + Route Handlers, PostgreSQL ([Prisma](https://www.prisma.io/)), and a [Grammy](https://grammy.dev/) bot for Telegram group notifications.

**Features**

- Kanban-style **tasks** with three **status tabs** (To Do / In Progress / Done), **drag to reorder** within a column, and **drag a card onto another status tab** to move it (persisted sort order via `sortOrder`).
- Optional **notifications inbox**, **mentions**, **attachments**, filters, members, overdue **cron**.
- Telegram **Mini App** auth (`x-telegram-init-data`) plus optional **dev bypass** for local browsers.

---

## Prerequisites

- **Node.js 20+**
- **[pnpm](https://pnpm.io/)**
- Docker (optional) for local Postgres via [`devops/docker-compose.yml`](devops/docker-compose.yml)

---

## Local setup

### 1. Database

Start Postgres:

```bash
docker compose -f devops/docker-compose.yml up -d
```

Example `DATABASE_URL` (Docker maps host port **2332**):

```
postgresql://taskmanager:taskmanager@localhost:2332/taskmanager
```

Put secrets in **`.env.local`**. Prisma CLI does not load `.env.local` by default unless you wrap commands (see below).

Apply migrations:

```bash
pnpm install
pnpm db:migrate
```

`db:migrate` runs **`prisma migrate dev`** with **`dotenv -e .env.local`** (loads your local env). Requires **`pnpm install`** so **`dotenv-cli`** and **`prisma`** exist in **`node_modules/.bin`**.

Production / CI against an existing DB (no prompts):

```bash
DATABASE_URL='postgresql://…' pnpm db:migrate:deploy
```

### 2. Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `BOT_TOKEN` | Yes (prod) | From [@BotFather](https://t.me/BotFather) |
| `TELEGRAM_GROUP_ID` | For group posts | e.g. `-100…` (supergroup with topics) |
| `TELEGRAM_NOTIF_THREAD_ID` | Optional | Forum tab for **task notifications** (`message_thread_id`) |
| `TELEGRAM_ATTACHED_THREAD_ID` | Optional | Forum tab where **file uploads** are posted as documents |
| `TELEGRAM_STORAGE_CHAT_ID` | Legacy fallback | Used for attachments only if `TELEGRAM_GROUP_ID` is unset |
| `NEXT_PUBLIC_APP_URL` | **Required for Mini App & webhooks built into the client** | Public HTTPS base URL (**no trailing slash**). Needed at **Docker build time** too if you use the Dockerfile — set the same value in Coolify **Build** env. |
| `CRON_SECRET` | **Production cron** | Long random secret; `GET /api/cron/reminders` requires `Authorization: Bearer <CRON_SECRET>` when set. Configure Coolify Scheduler (or similar) to call that URL daily. |
| `TELEGRAM_WEBHOOK_SECRET` | Recommended | Passed to Telegram `setWebhook` as `secret_token`; webhook checks `x-telegram-bot-api-secret-token`. |
| `TELEGRAM_MINI_APP_SHORT_NAME` | If no main Mini App | BotFather Mini App short name → group links `https://t.me/<bot>/<short_name>` |
| `DEFAULT_PROJECT_ID` | Optional | Project used when a request has no `x-project-id` header. Defaults to `default` (the project the migration moves existing data into). The `TELEGRAM_GROUP_ID` / `*_THREAD_ID` / `TELEGRAM_STORAGE_CHAT_ID` vars apply only to this project, until it has its own chat/topic ids stored in the DB. |
| `DEFAULT_PROJECT_AUTO_JOIN` | Optional | Default `true`: any authenticated Telegram user is added to the default project on first use (the old single-project behaviour). Set `false` to require joining through the project's Telegram group. |
| `TELEGRAM_API_ROOT` | Optional | Base URL of a self-hosted Bot API server (or a local fake for tests). Defaults to `https://api.telegram.org`. |
| `DEV_BYPASS_AUTH` | Dev only | If `true`, API accepts a mock user when `initData` is missing (desktop browser). **Never enable in production.** |

### 3. Run the dev server

```bash
pnpm dev
```

Open [http://localhost:4000](http://localhost:4000) (port is defined in **`package.json`**).

---

## Docker & Coolify

The repo includes a multi-stage **`Dockerfile`** (`node:20-bookworm-slim`, **pnpm**, **Next.js `output: "standalone"`**). The runtime image listens on **`PORT`** (default **3000**).

### Coolify checklist

1. **Postgres**: Add a Postgres service (or managed DB) and copy the **`DATABASE_URL`** Coolify exposes (often an internal hostname + port).
2. **Resource type**: Deploy from this repo with **Dockerfile** build (not Nixpacks), or push a registry image built elsewhere.
3. **Runtime environment**: Paste the same table env vars as in [§2 Environment variables](#2-environment-variables) (at minimum `DATABASE_URL`, `BOT_TOKEN`, `NEXT_PUBLIC_APP_URL`, etc.).
4. **Build variables**: Any **`NEXT_PUBLIC_*`** variables must be defined for the **Docker build**, because Next inlines them into the browser bundle. In Coolify, mirror them under “Build Variables” / “Build Secrets” exactly as production (especially **`NEXT_PUBLIC_APP_URL`**).
5. **Published port**: Map the container **`3000`** (or rely on **`PORT`** if Coolify injects one — Next honours `process.env.PORT`).
6. **Database migrations:** The app does **not** auto-migrate on boot.  
   - **Coolify / Docker (production image):** open the app container terminal and run (requires **`DATABASE_URL`** in the container env — Coolify usually injects it):

     ```bash
     db-migrate-deploy
     ```

     Rebuild/redeploy after pulling the latest `Dockerfile`, which ships **`prisma/`** and **`prisma@6.19.3`** globally (avoids `npx prisma` installing Prisma **7**).  
   - **Local / CI:** from the repo clone: `DATABASE_URL=… pnpm db:migrate:deploy` (or **`pnpm db:migrate`** for interactive `migrate dev`; that needs **`pnpm install`** so **`dotenv-cli`** exists — see Scripts).
7. **Telegram menu + webhook (`/api/bot/setup`)**:  
   - **From Coolify container terminal / `docker exec`:** use the image helper (**no `pnpm`** — Corepack/npm are not wired for production, and this image doesn’t include the repo). **`CRON_SECRET`** must exist in that container’s runtime env:

     ```bash
     telegram-bot-setup
     ```

     That `POST`s to **`http://127.0.0.1:${PORT}/api/bot/setup`** (`PORT` defaults to **3000**).  
   - **From your laptop** (recommended if you prefer pnpm):

     ```bash
     BOT_SETUP_BASE_URL="https://<your-domain>" pnpm bot:setup
     ```

### Docker build manually

```bash
docker build -t tg-taskmanager:local .

# DATABASE_URL etc. supplied by orchestrator at run time — not bake-time secrets:
docker run --rm -p 3000:3000 \
  -e DATABASE_URL="postgresql://…" \
  -e BOT_TOKEN="…" \
  -e NEXT_PUBLIC_APP_URL="https://tasks.example.com" \
  tg-taskmanager:local
```

Rebuild whenever you change **`NEXT_PUBLIC_*`** (client bundle depends on build-time env).

### Migrations in the production container

- **`pnpm db:migrate`** is **local only** (`migrate dev` + **dotenv-cli**). The production image does not include **dotenv-cli** → **`dotenv: not found`**.
- **`npx prisma`** without a pinned version can pull **Prisma 7**, while this app uses **6.x**, and older images had **no `/app/prisma`** tree.
- Redeploy from the current Dockerfile, then in the Coolify container run **`db-migrate-deploy`** (**`DATABASE_URL`** must be present in that environment).

---

## Testing the app locally

### Why you might see `401` and `members.map is not a function`

APIs require auth via **`x-telegram-init-data`** and a valid HMAC (needs **`BOT_TOKEN`**), or [`DEV_BYPASS_AUTH=true`](lib/auth.ts). In a normal desktop browser, **`initData` is empty**, so without the bypass you get **401**. Client code treats non-array responses as empty lists where fixed.

### Quick local flow (no Telegram client)

1. Postgres running + **`DATABASE_URL`** in `.env.local`.
2. **`.env.local`**: `DEV_BYPASS_AUTH=true`, optional **`BOT_TOKEN`** for mixed testing.
3. `pnpm db:migrate` then `pnpm dev`.
4. Open **http://localhost:4000** — create tasks, use **Kanban**, **grab handle (⋮⋮)** to reorder or drag onto another **status tab**, filters, Members, Notify, Notifications if enabled.

### Testing with a real Telegram Mini App

1. **`BOT_TOKEN`**, **`DEV_BYPASS_AUTH` unset**.
2. Deploy or tunnel with HTTPS; open the Mini App **from Telegram** so `WebApp.initData` is populated.
3. Prefer **`pnpm build && pnpm preview:tunnel`** while using ngrok (see below).

### WebSocket / HMR errors through ngrok (free)

Next **dev** uses **`/_next/webpack-hmr`**. Free ngrok often breaks that WebSocket.

- **Fix:** use a **production** server: `pnpm build && pnpm preview:tunnel`, then `ngrok http 4000`.

### Mini App stuck on “Loading…”

1. Reload after URL changes (Telegram caches).
2. Safari remote debug (iOS) → Console for errors.
3. **`BOT_TOKEN`** must match the bot used in the Mini App.
4. URL must be **HTTPS** and return **200**.
5. Open via the bot’s menu, not a pasted external URL, so **`initData`** is present.

### Optional checks

| Check | How |
|-------|-----|
| Group notifications | `TELEGRAM_GROUP_ID` + optional thread ids |
| Attachments topic | `TELEGRAM_ATTACHED_THREAD_ID` |
| @mentions | `@username` in task/comment texts |
| Avatars | `photo_url` / `getUserProfilePhotos` caching |
| Overdue reminders | `GET /api/cron/reminders` with **`Authorization: Bearer $CRON_SECRET`** (scheduler in Coolify / cron) |
| Webhook | `POST /api/webhook` → **`pnpm bot:setup`** (laptop), **`telegram-bot-setup`** (Coolify/container), or manual `setWebhook` |

---

## Telegram Mini App

1. Create a bot, get **`BOT_TOKEN`**.
2. Register the Mini App URL in BotFather — must match **`NEXT_PUBLIC_APP_URL`** (HTTPS, no trailing slash).

### Open from a group

1. Set **`NEXT_PUBLIC_APP_URL`** to your public URL.
2. Register menu + webhook (needs **`CRON_SECRET`**, **`BOT_TOKEN`**, and a reachable server).

   **Coolify / Docker container terminal** — do **`not`** use **`pnpm bot:setup`**: production image has no repo and Corepack/cache is unreliable. Run:

   ```bash
   telegram-bot-setup
   ```

   Requires **`CRON_SECRET`** on that container (**`printenv CRON_SECRET`**). Uses **`http://127.0.0.1:${PORT}/api/bot/setup`** (default **`PORT=3000`**).

   **Local dev** (Next on **4000**):

   ```bash
   pnpm bot:setup
   ```

   **Laptop → deployed HTTPS**:

   ```bash
   BOT_SETUP_BASE_URL="https://your-coolify-domain.example" pnpm bot:setup
   ```

3. Add the bot to the group; **`/tasks`**, **`/start`**, **`/board`** replies include an Open Task Manager link (group rules differ from DM — see Grammy handlers).

The group link carries the group's project id as `startapp` (`t.me/<bot>/<short_name>?startapp=<projectId>`), so the Mini App opens straight on that group's board. Opening from a DM or the menu button shows the project picker (it jumps to the last-used project).

Webhook troubleshooting and forum topics are unchanged from previous docs — see [`lib/bot-handlers.ts`](lib/bot-handlers.ts) and BotFather short name if needed.

---

## Bot webhook

**`pnpm bot:setup`** (laptop/dev) or **`telegram-bot-setup`** (inside Docker) registers the webhook at **`{NEXT_PUBLIC_APP_URL}/api/webhook`**.

Manual `setWebhook` example:

```json
POST https://api.telegram.org/bot<TOKEN>/setWebhook
{
  "url": "https://your-domain.com/api/webhook",
  "secret_token": "<TELEGRAM_WEBHOOK_SECRET>",
  "allowed_updates": ["message", "chat_member", "my_chat_member"],
  "drop_pending_updates": true
}
```

---

## Scheduled overdue reminders

- [`app/api/cron/reminders/route.ts`](app/api/cron/reminders/route.ts) posts overdue summaries.
- **Vercel:** [`vercel.json`](vercel.json) can schedule a daily hit (if you deploy there).
- **Coolify:** add a **Scheduled Task** (HTTP GET) to `https://<your-domain>/api/cron/reminders` with header **`Authorization: Bearer <CRON_SECRET>`** when **`CRON_SECRET`** is set.

---

## Projects (multi-tenant)

Every task, notification and member belongs to a **project**. A project is usually bound to one Telegram group; personal projects (no group) can be created from the picker.

- **Pages:** `/` is the project picker; each board lives at `/p/<projectId>` (`/members`, `/notifications`, `/notify` under it).
- **API scoping:** the client sends `x-project-id` with every project-level call (via `useApi()` in [`providers/ProjectProvider.tsx`](providers/ProjectProvider.tsx)); the server checks membership in [`lib/project-auth.ts`](lib/project-auth.ts). Task-level routes (`/api/tasks/<id>/…`) resolve the project from the task.
- **Project API:** `GET/POST /api/projects` (list mine / create personal), `GET/PATCH /api/projects/<id>` (details / rename — admins only).
- **Existing data** was migrated into the project with id `default`, which still uses the `TELEGRAM_*` env vars for its group and topics. The first time the bot sees the `TELEGRAM_GROUP_ID` group (e.g. `/tasks` there), that group is bound to the default project in the DB.

### Groups and the bot

| Event in Telegram | What happens |
|---|---|
| Bot added to a group | A project named after the group is created (or an archived one restored). Whoever added the bot is its **OWNER**. |
| Bot removed from the group | The project is **archived** (hidden, data kept). Re-adding the bot restores it. |
| `/tasks` in a group the bot was already in | Creates the project on first use. |
| Someone writes in the group | They become a project **MEMBER**. |
| Member promoted / demoted / leaves | Role becomes **ADMIN** / **MEMBER**, or they are removed. The OWNER is never demoted or removed. Needs the bot to be a group **admin** (Telegram only sends `chat_member` updates to admins). |
| Group upgraded to a supergroup | The project follows the new chat id. |
| Someone opens the board before ever writing | The app asks Telegram (`getChatMember`) and adds them if they are in the group. |
| `/settopic notifications` or `/settopic files` inside a forum topic | Group or project admins choose where task updates / attachments are posted. Sent in General, it goes back to General. |

**Roles:** OWNER and ADMIN can rename the project and delete any task, comment or attachment; MEMBERs can delete only their own.

Once your existing group members have been synced, set `DEFAULT_PROJECT_AUTO_JOIN=false` so the default project is no longer open to every Telegram user.

---

## Project layout (high level)

| Path | Purpose |
|------|---------|
| `app/page.tsx` | Project picker / redirect (Telegram `start_param`, last used project) |
| `app/p/[projectId]/page.tsx` | Kanban (status tabs, reorder, drag-to-status) |
| `app/p/[projectId]/notifications/page.tsx` | Notifications inbox |
| `app/api/projects/*` | List, create, read, rename projects |
| `app/api/tasks/*` | Tasks CRUD, filters, **`POST /api/tasks/reorder`** |
| `app/api/webhook/route.ts` | Telegram updates |
| `lib/auth.ts` | `initData` / bypass |
| `lib/project-auth.ts` | Project membership checks for every API route |
| `lib/project-sync.ts` | Keeps projects in step with Telegram groups (create, archive, migrate, roles, topics) |
| `Dockerfile` | Production image for Coolify / Docker |
| `prisma/` | Schema + migrations |

---

## Scripts

| Command | Purpose |
|---------|---------|
| `pnpm dev` | Next.js dev (:4000) |
| `pnpm build` | Production build (standalone output → `.next/standalone`) |
| `pnpm start` | Next production server (default Next port unless `PORT` set) |
| `pnpm preview:tunnel` | **`next start --port 4000`** — pair with ngrok |
| `pnpm db:migrate` | Local **`migrate dev`** (loads `.env.local` via **dotenv-cli** — requires full **`pnpm install`**, not production Docker) |
| `pnpm db:migrate:deploy` | **`prisma migrate deploy`** from repo (set **`DATABASE_URL`**) |
| `db-migrate-deploy` | **`prisma migrate deploy`** inside **Docker/Coolify** (uses bundled schema + **`prisma@6.19.3`**) |
| `pnpm db:studio` | Prisma Studio with `.env.local` |
| `pnpm bot:setup` | Menu + webhook (local dev / laptop; optional `BOT_SETUP_BASE_URL`) |
| `telegram-bot-setup` | Same from **inside** the production container (Docker/Coolify; `curl` + `CRON_SECRET`) |
