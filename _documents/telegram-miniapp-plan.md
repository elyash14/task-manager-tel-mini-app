# Telegram Mini App — Task Manager: Project Plan

## Overview

A Telegram Mini App for group task management built with **Next.js** (frontend + backend in one), **PostgreSQL**, and the **Telegram Bot API**. No separate backend server needed — Next.js Route Handlers serve as the API layer.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14 (App Router) + Tailwind CSS |
| Backend | Next.js Route Handlers (API routes) |
| Database | PostgreSQL via Prisma ORM |
| Bot | `grammy` (Telegram Bot framework) |
| Auth | Telegram `initData` HMAC validation |
| Deployment | Vercel (frontend + API) + Supabase (PostgreSQL) |
| Drag & Drop | `dnd-kit` |

---

## Features

1. **Kanban Board** — Todo / In Progress / Done columns with task assignment, filters, and management
2. **Notifications** — Send messages to the Telegram group when task events occur
3. **Members** — Show all real users (no bots) from the Telegram group

---

## Phase 1 — Project Setup & Auth

### Goals
- Initialize the Next.js project
- Connect to PostgreSQL via Prisma
- Implement Telegram Mini App authentication

### Steps

**1.1 Bootstrap the project**
```bash
npx create-next-app@latest tg-taskmanager --typescript --tailwind --app
cd tg-taskmanager
npm install prisma @prisma/client grammy @twa-dev/sdk dnd-kit
npx prisma init
```

**1.2 Configure Telegram Mini App**

In `app/layout.tsx`, initialize the Telegram Web App SDK on load:
```tsx
'use client';
import { useEffect } from 'react';

export default function RootLayout({ children }) {
  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (tg) {
      tg.ready();
      tg.expand();
    }
  }, []);
  return <html><body>{children}</body></html>;
}
```

**1.3 Auth middleware — validate initData**

Every API route must validate the Telegram `initData` HMAC signature using your bot token. This confirms the request is genuinely from a Telegram user.

```ts
// lib/auth.ts
import crypto from 'crypto';

export function validateInitData(initData: string, botToken: string): boolean {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  params.delete('hash');

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  return computedHash === hash;
}
```

**1.4 Extract user from initData**
```ts
export function getUserFromInitData(initData: string) {
  const params = new URLSearchParams(initData);
  return JSON.parse(params.get('user') || '{}');
}
```

---

## Phase 2 — Database Schema

### Prisma Schema (`prisma/schema.prisma`)

```prisma
model User {
  id         Int      @id  // Telegram user ID
  username   String?
  firstName  String
  lastName   String?
  isBot      Boolean  @default(false)
  assignedTasks Task[] @relation("Assignee")
  createdTasks  Task[] @relation("Creator")
}

model Task {
  id          String   @id @default(cuid())
  title       String
  description String?
  status      Status   @default(TODO)
  priority    Priority @default(MEDIUM)
  labels      String[]
  dueDate     DateTime?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  assigneeId  Int?
  assignee    User?  @relation("Assignee", fields: [assigneeId], references: [id])
  createdById Int
  createdBy   User   @relation("Creator", fields: [createdById], references: [id])
}

enum Status {
  TODO
  INPROGRESS
  DONE
}

enum Priority {
  LOW
  MEDIUM
  HIGH
}
```

Run migrations:
```bash
npx prisma migrate dev --name init
```

---

## Phase 3 — Kanban Board

### Goals
- Render three columns: Todo, In Progress, Done
- Drag tasks between columns
- Create, edit, assign, and delete tasks
- Filter by assignee, priority, label, due date

### API Routes

| Method | Route | Description |
|---|---|---|
| GET | `/api/tasks` | List all tasks (supports `?status=`, `?assignee=`, `?priority=`) |
| POST | `/api/tasks` | Create a new task |
| PATCH | `/api/tasks/[id]` | Update task (status, assignee, etc.) |
| DELETE | `/api/tasks/[id]` | Delete a task |

### Example: GET /api/tasks
```ts
// app/api/tasks/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { validateInitData } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  const initData = req.headers.get('x-init-data') || '';
  if (!validateInitData(initData, process.env.BOT_TOKEN!)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const tasks = await prisma.task.findMany({
    where: {
      status: searchParams.get('status') as any || undefined,
      assigneeId: searchParams.get('assignee') ? Number(searchParams.get('assignee')) : undefined,
      priority: searchParams.get('priority') as any || undefined,
    },
    include: { assignee: true, createdBy: true },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json(tasks);
}
```

### Kanban UI Structure

```
app/
  page.tsx              ← Kanban board (default view)
  components/
    KanbanBoard.tsx     ← 3-column DnD board
    TaskCard.tsx        ← Individual task card
    TaskDrawer.tsx      ← Create/edit task side panel
    FilterBar.tsx       ← Assignee, priority, label filters
    MemberPicker.tsx    ← Dropdown to assign a task
```

### Drag and Drop
Use `dnd-kit` with `DndContext` and `SortableContext`. On drop, call `PATCH /api/tasks/[id]` with the new `status`.

---

## Phase 4 — Members Page

### Goals
- Fetch all real users (non-bots) from the Telegram group
- Cache them in the `User` table
- Display them in the app (used for task assignment)

### How it works

The bot must be an admin in the group. Use `getChatMembers` via the Bot API and filter out bots:

```ts
// app/api/members/route.ts
import { bot } from '@/lib/bot';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  // validate initData ...

  const chatId = process.env.TELEGRAM_GROUP_ID!;
  const members = await bot.api.getChatAdministrators(chatId);

  const humans = members.filter(m => !m.user.is_bot).map(m => ({
    id: m.user.id,
    username: m.user.username ?? null,
    firstName: m.user.first_name,
    lastName: m.user.last_name ?? null,
    isBot: false,
  }));

  // Upsert into DB
  await Promise.all(humans.map(u =>
    prisma.user.upsert({ where: { id: u.id }, update: u, create: u })
  ));

  return NextResponse.json(humans);
}
```

> **Note:** `getChatAdministrators` works without special permissions. For full member lists you need the bot to have admin rights. Consider calling this on app load and refreshing every few minutes.

---

## Phase 5 — Notifications

### Goals
- Notify the group when tasks are assigned, completed, or overdue
- Allow manual "notify group" from within the app

### Bot setup (`lib/bot.ts`)
```ts
import { Bot } from 'grammy';
export const bot = new Bot(process.env.BOT_TOKEN!);
```

### Notification triggers

| Event | Message sent to group |
|---|---|
| Task assigned | "📋 *[Task title]* was assigned to @username by @creator" |
| Task marked Done | "✅ *[Task title]* was completed by @username" |
| Manual ping | Custom message typed in the app |

### Example notification call
```ts
// lib/notify.ts
import { bot } from './bot';

export async function notifyGroup(message: string) {
  await bot.api.sendMessage(process.env.TELEGRAM_GROUP_ID!, message, {
    parse_mode: 'MarkdownV2',
  });
}
```

Call `notifyGroup(...)` inside your PATCH task route when status changes to `DONE` or when `assigneeId` changes.

### Scheduled overdue reminders
Use Vercel Cron Jobs (free tier: 1/day) or an external cron service:

```ts
// app/api/cron/reminders/route.ts
export async function GET() {
  const overdue = await prisma.task.findMany({
    where: { dueDate: { lt: new Date() }, status: { not: 'DONE' } },
    include: { assignee: true },
  });

  for (const task of overdue) {
    await notifyGroup(`⏰ Task *${task.title}* is overdue!`);
  }

  return new Response('ok');
}
```

---

## Phase 6 — Deployment

### Environment variables (`.env`)
```
DATABASE_URL=postgresql://...
BOT_TOKEN=your_telegram_bot_token
TELEGRAM_GROUP_ID=-100xxxxxxxxxx
NEXT_PUBLIC_APP_URL=https://your-app.vercel.app
```

### Steps

1. **Create the bot** via [@BotFather](https://t.me/BotFather), get the token
2. **Set up Supabase** (free PostgreSQL), copy the connection string
3. **Deploy to Vercel** — connect your GitHub repo, add env vars
4. **Register the Mini App** in BotFather: `/newapp` → set the URL to your Vercel deployment
5. **Set bot webhook** (for receiving bot commands if needed):
   ```
   POST https://api.telegram.org/bot<TOKEN>/setWebhook
   Body: { "url": "https://your-app.vercel.app/api/webhook" }
   ```
6. **Add bot to your Telegram group** as an admin

---

## Folder Structure

```
tg-taskmanager/
├── app/
│   ├── layout.tsx
│   ├── page.tsx                  ← Kanban board
│   ├── members/
│   │   └── page.tsx              ← Members list
│   └── api/
│       ├── tasks/
│       │   ├── route.ts          ← GET, POST
│       │   └── [id]/route.ts     ← PATCH, DELETE
│       ├── members/route.ts
│       ├── notifications/route.ts
│       └── cron/reminders/route.ts
├── components/
│   ├── KanbanBoard.tsx
│   ├── TaskCard.tsx
│   ├── TaskDrawer.tsx
│   ├── FilterBar.tsx
│   └── MemberPicker.tsx
├── lib/
│   ├── auth.ts                   ← initData validation
│   ├── bot.ts                    ← grammy bot instance
│   ├── notify.ts                 ← notification helpers
│   └── prisma.ts                 ← Prisma client singleton
├── prisma/
│   └── schema.prisma
└── .env
```

---

## Key Gotchas

- **Always call `tg.ready()` and `tg.expand()`** on app load — otherwise the mini app appears in a small collapsed state
- **Validate `initData` on every API request** — never trust client-sent user IDs
- **Bot must be a group admin** to fetch member lists
- **`initData` has a short validity window** — re-send it as a header on every request, don't cache it for long periods
- **Vercel's free plan limits** serverless function duration to 10s — keep DB queries fast; add indexes on `status`, `assigneeId`, `dueDate`
- **MarkdownV2 escaping** — Telegram's MarkdownV2 requires escaping special characters (`_`, `*`, `[`, etc.) in notification messages
