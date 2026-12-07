import {
  getProjectChatId,
  getProjectStorageChatId,
  type ProjectTelegramFields,
} from "@/lib/project-telegram";

export type AppFeatureKey = "attachments" | "groupNotify" | "fileDownload";

export interface FeatureState {
  enabled: boolean;
  message: string;
}

function botOk(): boolean {
  return Boolean(process.env.BOT_TOKEN?.trim());
}

export function getAppFeatures(
  project: ProjectTelegramFields
): Record<AppFeatureKey, FeatureState> {
  const hasBot = botOk();
  const groupChatId = getProjectChatId(project);
  const storageChatConfigured = () => Boolean(getProjectStorageChatId(project));

  let attachmentsMsg = "";
  if (!hasBot) {
    attachmentsMsg =
      "Attachments need the bot configured (BOT_TOKEN) on the server.";
  } else if (!storageChatConfigured()) {
    attachmentsMsg =
      "Link this project to a Telegram group so files can upload to Telegram.";
  }

  let groupMsg = "";
  if (!hasBot) {
    groupMsg = "Notify group requires BOT_TOKEN.";
  } else if (!groupChatId) {
    groupMsg =
      "This project is not linked to a Telegram group yet.";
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
      enabled: hasBot && Boolean(groupChatId),
      message: groupMsg || "Send manual messages to the configured group.",
    },
    fileDownload: {
      enabled: hasBot,
      message:
        fileDownloadMsg || "Attachment download uses the bot token to fetch files.",
    },
  };
}
