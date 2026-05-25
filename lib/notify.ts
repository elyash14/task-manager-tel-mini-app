import { bot } from "./bot";
import { getNotifThreadId, getTelegramGroupId } from "./telegram-config";

export function escapeMarkdownV2(text: string): string {
  return text.replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, "\\$&");
}

export async function notifyGroup(message: string): Promise<void> {
  const groupId = getTelegramGroupId();
  if (!groupId || !process.env.BOT_TOKEN) return;

  const message_thread_id = getNotifThreadId();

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
