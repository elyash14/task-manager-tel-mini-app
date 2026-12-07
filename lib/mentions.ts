import { prisma } from "@/lib/prisma";
import { escapeMarkdownV2, notifyUser } from "@/lib/notify";
import {
  NOTIFICATION_TYPES,
  recordPersonalNotifications,
} from "@/lib/record-notification";

/** Telegram usernames: 5–32 chars, letters, digits, underscore. */
const MENTION_REGEX = /@([a-zA-Z][a-zA-Z0-9_]{4,31})/g;

export function extractMentionUsernames(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(MENTION_REGEX)) {
    const u = match[1]?.toLowerCase();
    if (u) found.add(u);
  }
  return [...found];
}

/** Resolves @usernames to users who are members of the project. */
export async function resolveMentionedUsers(text: string, projectId: string) {
  const names = extractMentionUsernames(text);
  if (names.length === 0) return [];

  const users = await prisma.user.findMany({
    where: {
      isBot: false,
      projectMemberships: { some: { projectId } },
      OR: names.map((name) => ({
        username: { equals: name, mode: "insensitive" as const },
      })),
    },
  });

  const byLower = new Map(
    users.filter((u) => u.username).map((u) => [u.username!.toLowerCase(), u])
  );
  return names
    .map((n) => byLower.get(n))
    .filter((u): u is NonNullable<typeof u> => u != null);
}

export async function notifyMentionedUsers(options: {
  projectId: string;
  texts: string[];
  taskTitle: string;
  taskId?: string;
  mentionType?: "MENTION_TASK" | "MENTION_COMMENT" | "MENTION_ANNOUNCEMENT";
  context: string;
  actorName: string;
  excludeUserId?: number;
}): Promise<void> {
  const {
    projectId,
    texts,
    taskTitle,
    taskId,
    mentionType,
    context,
    actorName,
    excludeUserId,
  } = options;
  const combined = texts.join("\n");
  const users = await resolveMentionedUsers(combined, projectId);
  const safeTitle = escapeMarkdownV2(taskTitle);
  const safeActor = escapeMarkdownV2(actorName);
  const safeContext = escapeMarkdownV2(context);

  const recipients = users.filter(
    (u) => excludeUserId === undefined || u.id !== BigInt(excludeUserId)
  );

  await Promise.all(
    recipients.map((u) =>
      notifyUser(
        u.id,
        `📣 *You were mentioned*\n*${safeTitle}*\n${safeContext}\nby ${safeActor}`
      )
    )
  );

  if (
    mentionType &&
    recipients.length > 0 &&
    (taskId || mentionType === "MENTION_ANNOUNCEMENT")
  ) {
    const type =
      mentionType === "MENTION_COMMENT"
        ? NOTIFICATION_TYPES.MENTION_COMMENT
        : mentionType === "MENTION_ANNOUNCEMENT"
          ? NOTIFICATION_TYPES.MENTION_ANNOUNCEMENT
          : NOTIFICATION_TYPES.MENTION_TASK;
    await recordPersonalNotifications(
      recipients.map((u) => u.id),
      {
        projectId,
        type,
        title:
          mentionType === "MENTION_ANNOUNCEMENT"
            ? "Mentioned in group announcement"
            : `Mention in: ${taskTitle}`,
        body: `${context} — ${actorName}`,
        taskId: taskId ?? null,
      }
    );
  }
}
