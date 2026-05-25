import { getTelegramGroupId } from "@/lib/telegram-config";

export type AppFeatureKey = "attachments" | "groupNotify" | "fileDownload";

export interface FeatureState {
  enabled: boolean;
  message: string;
}

function botOk(): boolean {
  return Boolean(process.env.BOT_TOKEN?.trim());
}

function storageChatConfigured(): boolean {
  return Boolean(
    getTelegramGroupId() ||
      process.env.TELEGRAM_STORAGE_CHAT_ID?.trim()
  );
}

export function getAppFeatures(): Record<AppFeatureKey, FeatureState> {
  const hasBot = botOk();

  let attachmentsMsg = "";
  if (!hasBot) {
    attachmentsMsg =
      "Attachments need the bot configured (BOT_TOKEN) on the server.";
  } else if (!storageChatConfigured()) {
    attachmentsMsg =
      "Set TELEGRAM_GROUP_ID (and TELEGRAM_ATTACHED_THREAD_ID for forum topics) or TELEGRAM_STORAGE_CHAT_ID so files can upload to Telegram.";
  }

  let groupMsg = "";
  if (!hasBot) {
    groupMsg = "Notify group requires BOT_TOKEN.";
  } else if (!getTelegramGroupId()) {
    groupMsg =
      "Set TELEGRAM_GROUP_ID to send messages to your team’s Telegram group.";
  }

  let fileDownloadMsg = "";
  if (!hasBot) {
    fileDownloadMsg =
      "Download links need BOT_TOKEN to resolve Telegram file URLs.";
  }

  return {
    attachments: {
      enabled: hasBot && storageChatConfigured(),
      message: attachmentsMsg || "Files are uploaded to Telegram and linked from tasks.",
    },
    groupNotify: {
      enabled: hasBot && Boolean(getTelegramGroupId()),
      message: groupMsg || "Send manual messages to the configured group.",
    },
    fileDownload: {
      enabled: hasBot,
      message:
        fileDownloadMsg || "Attachment download uses the bot token to fetch files.",
    },
  };
}
