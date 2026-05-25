import { bot } from "./bot";

export function escapeMarkdownV2(text: string): string {
  return text.replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, "\\$&");
}

function parseTopicThreadId(): number | undefined {
  const raw = process.env.TELEGRAM_TOPIC_ID?.trim();
  if (!raw) return undefined;
  const id = parseInt(raw, 10);
  if (!Number.isFinite(id) || id <= 0) {
    console.warn(
      "[notify] TELEGRAM_TOPIC_ID must be a positive integer (forum topic / tab id). Ignoring."
    );
    return undefined;
  }
  return id;
}

export async function notifyGroup(message: string): Promise<void> {
  const groupId = process.env.TELEGRAM_GROUP_ID;
  if (!groupId || !process.env.BOT_TOKEN) return;

  const message_thread_id = parseTopicThreadId();

  try {
    await bot.api.sendMessage(groupId, message, {
      parse_mode: "MarkdownV2",
      ...(message_thread_id !== undefined ? { message_thread_id } : {}),
    });
  } catch (err) {
    console.error("Failed to send Telegram notification:", err);
  }
}

export async function notifyUser(userId: number, message: string): Promise<void> {
  if (!process.env.BOT_TOKEN) return;
  try {
    await bot.api.sendMessage(userId, message, { parse_mode: "MarkdownV2" });
  } catch (err) {
    console.error(`Failed to send Telegram DM to ${userId}:`, err);
  }
}
