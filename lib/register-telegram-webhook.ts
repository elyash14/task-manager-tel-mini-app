import type { Api } from "grammy";
import { getWebhookUrl } from "@/lib/mini-app-url";

const ALLOWED_UPDATES = ["message", "my_chat_member", "chat_member"] as const;

export async function registerTelegramWebhook(
  api: Api,
  options?: { dropPendingUpdates?: boolean }
) {
  const url = getWebhookUrl();
  if (!url) {
    throw new Error("NEXT_PUBLIC_APP_URL is not set (needed to build webhook URL)");
  }

  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();

  await api.setWebhook(url, {
    secret_token: secret || undefined,
    allowed_updates: [...ALLOWED_UPDATES],
    drop_pending_updates: options?.dropPendingUpdates ?? true,
  });

  return { url, hasSecret: Boolean(secret) };
}
