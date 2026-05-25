import { prisma } from "@/lib/prisma";
import { escapeMarkdownV2, notifyUser } from "@/lib/notify";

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

export async function resolveMentionedUsers(text: string) {
  const names = extractMentionUsernames(text);
  if (names.length === 0) return [];

  const users = await prisma.user.findMany({
    where: {
      isBot: false,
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
  texts: string[];
  taskTitle: string;
  context: string;
  actorName: string;
  excludeUserId?: number;
}): Promise<void> {
  const { texts, taskTitle, context, actorName, excludeUserId } = options;
  const combined = texts.join("\n");
  const users = await resolveMentionedUsers(combined);
  const safeTitle = escapeMarkdownV2(taskTitle);
  const safeActor = escapeMarkdownV2(actorName);
  const safeContext = escapeMarkdownV2(context);

  await Promise.all(
    users
      .filter((u) => u.id !== excludeUserId)
      .map((u) =>
        notifyUser(
          u.id,
          `📣 *You were mentioned*\n*${safeTitle}*\n${safeContext}\nby ${safeActor}`
        )
      )
  );
}
