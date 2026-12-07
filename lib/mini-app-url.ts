/**
 * Public HTTPS URL of the Mini App (ngrok / Vercel).
 * Used for Web App buttons and menu button — must match BotFather Mini App URL.
 */
export function getMiniAppUrl(): string | undefined {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ??
    process.env.MINI_APP_URL?.trim();
  if (!raw) return undefined;
  return raw.replace(/\/$/, "");
}

export function getWebhookUrl(): string | undefined {
  const base = getMiniAppUrl();
  if (!base) return undefined;
  return `${base}/api/webhook`;
}

function normalizeBotUsername(botUsername?: string): string | undefined {
  const user = botUsername?.trim() ?? process.env.TELEGRAM_BOT_USERNAME?.trim();
  if (!user) return undefined;
  return user.replace(/^@/, "");
}

/** Telegram only accepts A–Z, a–z, 0–9, _ and - in `startapp` (max 512 chars). */
function safeStartParam(value?: string): string | undefined {
  const v = value?.trim();
  return v && /^[A-Za-z0-9_-]{1,512}$/.test(v) ? v : undefined;
}

/** Web URL of a project board (used for `web_app` buttons in private chats). */
export function getProjectWebAppUrl(projectId?: string): string | undefined {
  const base = getMiniAppUrl();
  if (!base) return undefined;
  return projectId ? `${base}/p/${encodeURIComponent(projectId)}` : base;
}

/**
 * Direct link for groups (URL inline button).
 * Prefer named Mini App (`t.me/bot/shortname`) when BotFather has no main app.
 * Fallback: `t.me/bot?startapp` (requires main Mini App in BotFather).
 * `projectId` is passed as `startapp`, which the client reads from `start_param`
 * to open that project's board.
 */
export function getTelegramMiniAppOpenLink(
  botUsername?: string,
  projectId?: string
): string | undefined {
  const user = normalizeBotUsername(botUsername);
  if (!user) return getProjectWebAppUrl(projectId);

  const startParam = safeStartParam(projectId);
  const query = startParam ? `?startapp=${startParam}` : "?startapp";

  const shortName = process.env.TELEGRAM_MINI_APP_SHORT_NAME?.trim();
  if (shortName) {
    return `https://t.me/${user}/${shortName}${startParam ? query : ""}`;
  }

  return `https://t.me/${user}${query}`;
}

/** @deprecated Use getTelegramMiniAppOpenLink */
export function getTelegramStartAppLink(botUsername?: string): string | undefined {
  return getTelegramMiniAppOpenLink(botUsername);
}
