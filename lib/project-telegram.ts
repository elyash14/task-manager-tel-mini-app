import type { Project } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getAttachedThreadId,
  getNotifThreadId,
  getTelegramGroupId,
} from "@/lib/telegram-config";

/** Id of the project that legacy single-project data was migrated into. */
export const DEFAULT_PROJECT_ID =
  process.env.DEFAULT_PROJECT_ID?.trim() || "default";

export type ProjectTelegramFields = Pick<
  Project,
  "id" | "telegramChatId" | "notifThreadId" | "attachThreadId"
>;

function isDefault(project: Pick<Project, "id">): boolean {
  return project.id === DEFAULT_PROJECT_ID;
}

/**
 * Telegram group bound to the project. The default project falls back to the
 * legacy TELEGRAM_GROUP_ID env var until `telegramChatId` is stored in the DB.
 */
export function getProjectChatId(project: ProjectTelegramFields): string | undefined {
  if (project.telegramChatId != null) return project.telegramChatId.toString();
  return isDefault(project) ? getTelegramGroupId() : undefined;
}

export function getProjectNotifThreadId(project: ProjectTelegramFields): number | undefined {
  if (project.notifThreadId != null) return project.notifThreadId;
  return isDefault(project) ? getNotifThreadId() : undefined;
}

export function getProjectAttachThreadId(project: ProjectTelegramFields): number | undefined {
  if (project.attachThreadId != null) return project.attachThreadId;
  return isDefault(project) ? getAttachedThreadId() : undefined;
}

/** Chat where attachments are uploaded: the project group, or the legacy storage chat. */
export function getProjectStorageChatId(project: ProjectTelegramFields): string | undefined {
  const chat = getProjectChatId(project);
  if (chat) return chat;
  return isDefault(project)
    ? process.env.TELEGRAM_STORAGE_CHAT_ID?.trim() || undefined
    : undefined;
}

/** Finds the (non-archived) project bound to a Telegram chat, including the legacy env-configured group. */
export async function findProjectByChatId(chatId: number | bigint): Promise<Project | null> {
  const byDb = await prisma.project.findUnique({
    where: { telegramChatId: BigInt(chatId) },
  });
  if (byDb) return byDb.archivedAt ? null : byDb;

  const legacyGroup = getTelegramGroupId();
  if (legacyGroup && legacyGroup === String(chatId)) {
    const p = await prisma.project.findUnique({ where: { id: DEFAULT_PROJECT_ID } });
    if (p && !p.archivedAt && p.telegramChatId == null) return p;
  }
  return null;
}
