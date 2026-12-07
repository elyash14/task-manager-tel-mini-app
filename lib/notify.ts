import { bot } from "./bot";
import {
  getProjectChatId,
  getProjectNotifThreadId,
  type ProjectTelegramFields,
} from "./project-telegram";

export function escapeMarkdownV2(text: string): string {
  return text.replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, "\\$&");
}

/** Posts to the project's Telegram group (notification topic when configured). */
export async function notifyProject(
  project: ProjectTelegramFields,
  message: string
): Promise<void> {
  const chatId = getProjectChatId(project);
  if (!chatId || !process.env.BOT_TOKEN) return;

  const message_thread_id = getProjectNotifThreadId(project);

  try {
    await bot.api.sendMessage(chatId, message, {
      parse_mode: "MarkdownV2",
      ...(message_thread_id !== undefined ? { message_thread_id } : {}),
    });
  } catch (err) {
    console.error(`Failed to send Telegram notification (project ${project.id}):`, err);
  }
}

export async function notifyUser(userId: number | bigint, message: string): Promise<void> {
  if (!process.env.BOT_TOKEN) return;
  try {
    await bot.api.sendMessage(Number(userId), message, { parse_mode: "MarkdownV2" });
  } catch (err) {
    console.error(`Failed to send Telegram DM to ${userId}:`, err);
  }
}
