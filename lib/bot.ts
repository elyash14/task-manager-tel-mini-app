import { Bot } from "grammy";

/** During `next build` there is typically no BOT_TOKEN; use an invalid placeholder only for constructing the Grammy client shape. */
const PLACEHOLDER_TOKEN = "0:MISSING_BOT_TOKEN";

function resolveBotToken(): string {
  const t = process.env.BOT_TOKEN?.trim();
  if (t) return t;

  const isBuildPhase =
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.npm_lifecycle_event === "build";

  if (isBuildPhase) {
    return PLACEHOLDER_TOKEN;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("BOT_TOKEN environment variable is not set");
  }

  return PLACEHOLDER_TOKEN;
}

const globalForBot = globalThis as unknown as { bot: Bot | undefined };

/** Optional self-hosted Bot API server (or a local fake for tests), e.g. http://localhost:8081 */
const apiRoot = process.env.TELEGRAM_API_ROOT?.trim().replace(/\/$/, "");

export const bot: Bot =
  globalForBot.bot ??
  new Bot(resolveBotToken(), apiRoot ? { client: { apiRoot } } : undefined);

if (process.env.NODE_ENV !== "production") {
  globalForBot.bot = bot;
}
