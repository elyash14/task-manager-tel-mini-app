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

/**
 * Direct link for groups (URL inline button).
 * Prefer named Mini App (`t.me/bot/shortname`) when BotFather has no main app.
 * Fallback: `t.me/bot?startapp` (requires main Mini App in BotFather).
 */
export function getTelegramMiniAppOpenLink(botUsername?: string): string | undefined {
  const user = normalizeBotUsername(botUsername);
  if (!user) return getMiniAppUrl();

  const shortName = process.env.TELEGRAM_MINI_APP_SHORT_NAME?.trim();
  if (shortName) {
    return `https://t.me/${user}/${shortName}`;
  }

  return `https://t.me/${user}?startapp`;
}

/** @deprecated Use getTelegramMiniAppOpenLink */
export function getTelegramStartAppLink(botUsername?: string): string | undefined {
  return getTelegramMiniAppOpenLink(botUsername);
}
