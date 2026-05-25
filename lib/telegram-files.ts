import { bot } from "./bot";
import { InputFile } from "grammy";

/**
 * Uploads a file buffer to the Telegram Storage Chat.
 * Returns the Telegram file_id for later retrieval.
 */
export async function uploadToTelegram(
  buffer: Buffer,
  filename: string,
  _mimeType: string
): Promise<string> {
  const storageChatId = process.env.TELEGRAM_STORAGE_CHAT_ID;
  if (!storageChatId) {
    throw new Error("TELEGRAM_STORAGE_CHAT_ID is not configured");
  }

  const inputFile = new InputFile(buffer, filename);

  const message = await bot.api.sendDocument(storageChatId, inputFile, {
    caption: `📎 ${filename}`,
  });

  const fileId = message.document.file_id;
  return fileId;
}

/**
 * Resolves a Telegram file_id to a direct download URL.
 */
export async function getTelegramFileUrl(fileId: string): Promise<string> {
  const file = await bot.api.getFile(fileId);
  const token = process.env.BOT_TOKEN;
  return `https://api.telegram.org/file/bot${token}/${file.file_path}`;
}
