import { bot } from "./bot";
import { InputFile } from "grammy";
import {
  getAttachedThreadId,
  getTelegramGroupId,
} from "./telegram-config";

/**
 * Uploads a file to the group's attachment forum topic (or legacy storage chat).
 * Returns the Telegram file_id for later retrieval.
 */
export async function uploadToTelegram(
  buffer: Buffer,
  filename: string,
  mimeType: string,
  taskTitle?: string
): Promise<string> {
  const groupId = getTelegramGroupId();
  const attachedThreadId = getAttachedThreadId();

  const storageChatId = process.env.TELEGRAM_STORAGE_CHAT_ID?.trim();
  const chatId = groupId ?? storageChatId;

  if (!chatId) {
    throw new Error(
      "Set TELEGRAM_GROUP_ID (and TELEGRAM_ATTACHED_THREAD_ID for forum topics) or TELEGRAM_STORAGE_CHAT_ID"
    );
  }

  const inputFile = new InputFile(buffer, filename);
  const caption = taskTitle
    ? `📎 ${filename}\n📋 ${taskTitle}`
    : `📎 ${filename}`;

  const message = await bot.api.sendDocument(chatId, inputFile, {
    caption,
    ...(groupId && attachedThreadId !== undefined
      ? { message_thread_id: attachedThreadId }
      : {}),
  });

  if (!message.document?.file_id) {
    throw new Error("Telegram did not return a document file_id");
  }

  return message.document.file_id;
}

/**
 * Resolves a Telegram file_id to a direct download URL.
 */
export async function getTelegramFileUrl(fileId: string): Promise<string> {
  const file = await bot.api.getFile(fileId);
  const token = process.env.BOT_TOKEN;
  if (!token || !file.file_path) {
    throw new Error("Cannot resolve Telegram file URL");
  }
  return `https://api.telegram.org/file/bot${token}/${file.file_path}`;
}
