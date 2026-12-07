import { Prisma, type Project, type ProjectRole } from "@prisma/client";
import { bot } from "@/lib/bot";
import { prisma } from "@/lib/prisma";
import { DEFAULT_PROJECT_ID, getProjectChatId } from "@/lib/project-telegram";
import { getTelegramGroupId } from "@/lib/telegram-config";

/**
 * Keeps projects in step with Telegram groups: one project per group the bot is in,
 * members and roles mirrored from the group.
 */

export type TelegramMemberStatus =
  | "creator"
  | "administrator"
  | "member"
  | "restricted"
  | "left"
  | "kicked";

const PROJECT_NAME_MAX = 80;

function projectNameFromChat(title?: string): string {
  const name = title?.trim().replace(/\s+/g, " ");
  return (name || "Telegram group").slice(0, PROJECT_NAME_MAX);
}

/**
 * Project role implied by a Telegram chat status, or null when the user is not
 * in the group. Group admins become project ADMINs; OWNER is never granted here
 * (it belongs to whoever added the bot / created the project).
 */
export function roleFromTelegramStatus(
  status: TelegramMemberStatus | string,
  isMember?: boolean
): ProjectRole | null {
  switch (status) {
    case "creator":
    case "administrator":
      return "ADMIN";
    case "member":
      return "MEMBER";
    case "restricted":
      return isMember === false ? null : "MEMBER";
    default:
      return null;
  }
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/**
 * Returns the project bound to a group chat, creating it (or re-activating an
 * archived one) when needed. The legacy env-configured group adopts the default
 * project instead of getting a new one.
 */
export async function ensureProjectForChat(
  chat: { id: number; title?: string },
  addedByUserId?: number
): Promise<Project> {
  const chatId = BigInt(chat.id);

  let project = await prisma.project.findUnique({ where: { telegramChatId: chatId } });

  if (!project && getTelegramGroupId() === String(chat.id)) {
    const adopted = await prisma.project.updateMany({
      where: { id: DEFAULT_PROJECT_ID, telegramChatId: null },
      data: { telegramChatId: chatId },
    });
    if (adopted.count > 0) {
      project = await prisma.project.findUnique({ where: { id: DEFAULT_PROJECT_ID } });
    }
  }

  if (project) {
    if (project.archivedAt) {
      project = await prisma.project.update({
        where: { id: project.id },
        data: { archivedAt: null },
      });
    }
  } else {
    try {
      project = await prisma.project.create({
        data: {
          name: projectNameFromChat(chat.title),
          telegramChatId: chatId,
          createdById: addedByUserId,
          ...(addedByUserId
            ? { members: { create: { userId: addedByUserId, role: "OWNER" } } }
            : {}),
        },
      });
      return project;
    } catch (err) {
      // Two updates for the same chat raced; the other one created it.
      if (!isUniqueViolation(err)) throw err;
      project = await prisma.project.findUniqueOrThrow({ where: { telegramChatId: chatId } });
    }
  }

  if (addedByUserId) {
    await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: project.id, userId: addedByUserId } },
      create: { projectId: project.id, userId: addedByUserId, role: "ADMIN" },
      update: {},
    });
  }
  return project;
}

/** Bot was removed from the group: archive the project (data is kept; re-adding restores it). */
export async function archiveProjectForChat(chatId: number): Promise<void> {
  await prisma.project.updateMany({
    where: { telegramChatId: BigInt(chatId), archivedAt: null },
    data: { archivedAt: new Date() },
  });
}

/**
 * A group was upgraded to a supergroup and got a new id. Moves the project to the
 * new id. If an empty project was already auto-created for the new id (the bot can
 * see the supergroup before the migration message), its members are merged in and
 * it is deleted.
 */
export async function migrateProjectChat(oldChatId: number, newChatId: number): Promise<void> {
  const oldId = BigInt(oldChatId);
  const newId = BigInt(newChatId);

  await prisma.$transaction(async (tx) => {
    const source = await tx.project.findUnique({ where: { telegramChatId: oldId } });
    if (!source) return; // already migrated, or never had a project

    const target = await tx.project.findUnique({
      where: { telegramChatId: newId },
      include: { _count: { select: { tasks: true } } },
    });

    if (target) {
      if (target._count.tasks > 0) {
        console.warn(
          `[bot] chat ${oldChatId} migrated to ${newChatId}, but both have projects with tasks; leaving them separate`
        );
        return;
      }
      const targetMembers = await tx.projectMember.findMany({ where: { projectId: target.id } });
      for (const m of targetMembers) {
        await tx.projectMember.upsert({
          where: { projectId_userId: { projectId: source.id, userId: m.userId } },
          create: { projectId: source.id, userId: m.userId, role: m.role === "OWNER" ? "ADMIN" : m.role },
          update: {},
        });
      }
      await tx.project.delete({ where: { id: target.id } });
    }

    await tx.project.update({
      where: { id: source.id },
      data: { telegramChatId: newId, archivedAt: null },
    });
  });
}

/**
 * Mirrors one group member into the project: adds/updates them while they are in
 * the group, removes them when they leave. The project OWNER is never demoted or removed.
 */
export async function syncProjectMember(
  projectId: string,
  userId: number,
  status: TelegramMemberStatus | string,
  isMember?: boolean
): Promise<void> {
  const role = roleFromTelegramStatus(status, isMember);
  const existing = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
  });

  if (!role) {
    if (existing && existing.role !== "OWNER") {
      await prisma.projectMember.delete({ where: { projectId_userId: { projectId, userId } } });
    }
    return;
  }

  if (!existing) {
    await prisma.projectMember.create({ data: { projectId, userId, role } });
  } else if (existing.role !== "OWNER" && existing.role !== role) {
    await prisma.projectMember.update({
      where: { projectId_userId: { projectId, userId } },
      data: { role },
    });
  }
}

/** Adds a user who is known to be in the group, without changing an existing role. */
export async function addProjectMember(projectId: string, userId: number): Promise<void> {
  await prisma.projectMember.upsert({
    where: { projectId_userId: { projectId, userId } },
    create: { projectId, userId },
    update: {},
  });
}

export type TopicKind = "notifications" | "files";

/** Stores the forum topic used for notifications or attachments (null = General). */
export async function setProjectTopic(
  projectId: string,
  kind: TopicKind,
  threadId: number | null
): Promise<void> {
  await prisma.project.update({
    where: { id: projectId },
    data: kind === "notifications" ? { notifThreadId: threadId } : { attachThreadId: threadId },
  });
}

/**
 * Asks Telegram whether the user is in the project's group. Used when someone
 * opens a group's board before the bot has seen them write anything.
 * Returns the role to grant, or null.
 */
export async function telegramRoleInProjectChat(
  project: Pick<Project, "id" | "telegramChatId" | "notifThreadId" | "attachThreadId">,
  userId: number
): Promise<ProjectRole | null> {
  const chatId = getProjectChatId(project);
  if (!chatId || !process.env.BOT_TOKEN?.trim()) return null;
  try {
    const member = await bot.api.getChatMember(chatId, userId);
    const isMember = "is_member" in member ? member.is_member : undefined;
    return roleFromTelegramStatus(member.status, isMember);
  } catch (err) {
    console.warn(`[bot] getChatMember(${chatId}, ${userId}) failed:`, err);
    return null;
  }
}
