import { InlineKeyboard, type Context } from "grammy";
import type { Project } from "@prisma/client";
import { bot } from "@/lib/bot";
import {
  getMiniAppUrl,
  getProjectWebAppUrl,
  getTelegramMiniAppOpenLink,
} from "@/lib/mini-app-url";
import { prisma } from "@/lib/prisma";
import { findProjectByChatId } from "@/lib/project-telegram";
import {
  addProjectMember,
  archiveProjectForChat,
  ensureProjectForChat,
  migrateProjectChat,
  roleFromTelegramStatus,
  setProjectTopic,
  syncProjectMember,
  type TopicKind,
} from "@/lib/project-sync";

function isGroupChat(chatType?: string): boolean {
  return chatType === "group" || chatType === "supergroup";
}

/** Reply options that keep the bot's answer in the forum topic it was asked in. */
function topicReplyOptions(ctx: Context): { message_thread_id?: number } {
  const msg = ctx.msg;
  return msg && "is_topic_message" in msg && msg.is_topic_message && msg.message_thread_id
    ? { message_thread_id: msg.message_thread_id }
    : {};
}

/**
 * Private chats: web_app inline button (opens the project picker).
 * Groups: URL button carrying the group's project id (web_app inline is rejected
 * in groups with BUTTON_TYPE_INVALID).
 */
function openTaskManagerKeyboard(
  chatType?: string,
  botUsername?: string,
  projectId?: string
): InlineKeyboard | undefined {
  if (isGroupChat(chatType)) {
    const link = getTelegramMiniAppOpenLink(botUsername, projectId);
    if (!link) return undefined;
    return new InlineKeyboard().url("📋 Open Task Manager", link);
  }

  const appUrl = getMiniAppUrl();
  if (!appUrl) return undefined;
  return new InlineKeyboard().webApp("📋 Open Task Manager", appUrl);
}

async function upsertFromTelegramUser(u: {
  id: number;
  username?: string;
  first_name: string;
  last_name?: string;
  is_bot?: boolean;
}) {
  await prisma.user.upsert({
    where: { id: u.id },
    update: {
      username: u.username,
      firstName: u.first_name,
      lastName: u.last_name,
      isBot: u.is_bot ?? false,
    },
    create: {
      id: u.id,
      username: u.username,
      firstName: u.first_name,
      lastName: u.last_name ?? "",
      isBot: u.is_bot ?? false,
    },
  });
}

async function replyOpenMiniApp(ctx: Context, intro: string, project?: Project | null) {
  const chat = ctx.chat;
  const keyboard = openTaskManagerKeyboard(chat?.type, ctx.me?.username, project?.id);
  const thread = topicReplyOptions(ctx);

  if (!keyboard) {
    await ctx.reply(
      "Task Manager URL is not configured. Set NEXT_PUBLIC_APP_URL (and ensure the bot has a username for group links).",
      thread
    );
    return;
  }

  try {
    await ctx.reply(intro, { reply_markup: keyboard, ...thread });
  } catch (err) {
    console.error("[bot] replyOpenMiniApp failed:", err);
    const fallback =
      getTelegramMiniAppOpenLink(ctx.me?.username, project?.id) ??
      getProjectWebAppUrl(project?.id);
    if (fallback) {
      await ctx.reply(`${intro}\n\nOpen: ${fallback}`, thread);
    }
  }
}

const OPEN_IN_GROUP =
  "Tap the button below to open this group's task board. You can also send /tasks anytime.";

const OPEN_IN_PRIVATE =
  "Welcome! Tap the button below to open your task boards. Add me to a group to get a board for that group.";

async function handleOpenCommand(ctx: Context) {
  const chat = ctx.chat;
  if (ctx.from) await upsertFromTelegramUser(ctx.from);

  if (chat && isGroupChat(chat.type)) {
    // Groups the bot joined before projects existed get their project on first use.
    const project = await ensureProjectForChat(
      { id: chat.id, title: "title" in chat ? chat.title : undefined },
      undefined
    );
    if (ctx.from && !ctx.from.is_bot) await addProjectMember(project.id, ctx.from.id);
    await replyOpenMiniApp(ctx, OPEN_IN_GROUP, project);
    return;
  }

  await replyOpenMiniApp(ctx, OPEN_IN_PRIVATE);
}

/** Group admins (Telegram) or project admins may change project settings from the chat. */
async function canManageProject(ctx: Context, project: Project): Promise<boolean> {
  const from = ctx.from;
  const chat = ctx.chat;
  if (!from || !chat) return false;

  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: project.id, userId: from.id } },
    select: { role: true },
  });
  if (membership && membership.role !== "MEMBER") return true;

  try {
    const member = await ctx.api.getChatMember(chat.id, from.id);
    return member.status === "creator" || member.status === "administrator";
  } catch {
    return false;
  }
}

const SETTOPIC_HELP =
  "Usage (send inside the forum topic you want to use):\n" +
  "/settopic notifications — task updates are posted in this topic\n" +
  "/settopic files — task attachments are uploaded to this topic\n" +
  "Sent in General, the setting goes back to General.";

/** `/settopic notifications|files` — bind a forum topic to this group's project. */
async function handleSetTopic(ctx: Context) {
  const chat = ctx.chat;
  const thread = topicReplyOptions(ctx);
  if (!chat || !isGroupChat(chat.type)) {
    await ctx.reply("Use /settopic inside a group with topics.");
    return;
  }

  const arg = (typeof ctx.match === "string" ? ctx.match : "").trim().toLowerCase();
  const kind: TopicKind | null =
    arg === "notifications" || arg === "notif" || arg === "notify"
      ? "notifications"
      : arg === "files" || arg === "attachments"
        ? "files"
        : null;
  if (!kind) {
    await ctx.reply(SETTOPIC_HELP, thread);
    return;
  }

  if (!("is_forum" in chat) || !chat.is_forum) {
    await ctx.reply("This group has no topics. Enable topics in the group settings first.", thread);
    return;
  }

  if (ctx.from) await upsertFromTelegramUser(ctx.from);
  const project = await ensureProjectForChat({ id: chat.id, title: chat.title });

  if (!(await canManageProject(ctx, project))) {
    await ctx.reply("Only group admins can change where the task manager posts.", thread);
    return;
  }

  const threadId = thread.message_thread_id ?? null;
  await setProjectTopic(project.id, kind, threadId);

  const where = threadId ? "this topic" : "General";
  await ctx.reply(
    kind === "notifications"
      ? `✅ Task notifications will be posted in ${where}.`
      : `✅ Task attachments will be uploaded to ${where}.`,
    thread
  );
}

bot.command("start", handleOpenCommand);
bot.command(["tasks", "app", "board"], handleOpenCommand);
bot.command("settopic", handleSetTopic);

/** The bot itself was added to / removed from a group. */
bot.on("my_chat_member", async (ctx) => {
  const chat = ctx.chat;
  if (!chat || !isGroupChat(chat.type)) return;

  const was = ctx.myChatMember.old_chat_member.status;
  const now = ctx.myChatMember.new_chat_member.status;
  const inGroup = (s: string) => s === "member" || s === "administrator" || s === "restricted";

  if (inGroup(was) && !inGroup(now)) {
    await archiveProjectForChat(chat.id);
    return;
  }

  if (!inGroup(was) && inGroup(now)) {
    const adder = ctx.from && !ctx.from.is_bot ? ctx.from : undefined;
    if (adder) await upsertFromTelegramUser(adder);

    const project = await ensureProjectForChat(
      { id: chat.id, title: "title" in chat ? chat.title : undefined },
      adder?.id
    );

    await replyOpenMiniApp(
      ctx,
      `Task Manager is connected to this group — project “${project.name}”. ` +
        "Tap below to open the board, or send /tasks anytime." +
        ("is_forum" in chat && chat.is_forum
          ? "\n\nAdmins: send /settopic notifications or /settopic files inside a topic to choose where I post."
          : ""),
      project
    );
  }
});

/** Group membership changes (delivered only when the bot is a group admin). */
bot.on("chat_member", async (ctx) => {
  const member = ctx.chatMember.new_chat_member;
  const u = member.user;
  if (u.is_bot) return;

  const project = await findProjectByChatId(ctx.chat.id);
  if (!project) return;

  const isMember = "is_member" in member ? member.is_member : undefined;
  if (roleFromTelegramStatus(member.status, isMember)) {
    await upsertFromTelegramUser(u);
  }
  await syncProjectMember(project.id, u.id, member.status, isMember);
});

/** Group upgraded to a supergroup: Telegram moves it to a new chat id. */
bot.on("message:migrate_to_chat_id", async (ctx) => {
  await migrateProjectChat(ctx.chat.id, ctx.msg.migrate_to_chat_id);
});
bot.on("message:migrate_from_chat_id", async (ctx) => {
  await migrateProjectChat(ctx.msg.migrate_from_chat_id, ctx.chat.id);
});

bot.on("message", async (ctx) => {
  const u = ctx.from;
  if (!u) return;

  await upsertFromTelegramUser(u);
  if (!u.is_bot && isGroupChat(ctx.chat.type)) {
    const project = await findProjectByChatId(ctx.chat.id);
    if (project) await addProjectMember(project.id, u.id);
  }
});

bot.catch((err) => {
  console.error("[bot] handler error:", err);
});
