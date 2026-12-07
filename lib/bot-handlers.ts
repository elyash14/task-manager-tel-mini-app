import { InlineKeyboard, type Context } from "grammy";
import { bot } from "@/lib/bot";
import {
  getMiniAppUrl,
  getProjectWebAppUrl,
  getTelegramMiniAppOpenLink,
} from "@/lib/mini-app-url";
import { prisma } from "@/lib/prisma";
import { findProjectByChatId } from "@/lib/project-telegram";

function isGroupChat(chatType?: string): boolean {
  return chatType === "group" || chatType === "supergroup";
}

/**
 * Private chats: web_app inline button.
 * Groups: URL button (web_app inline is rejected with BUTTON_TYPE_INVALID).
 */
function openTaskManagerKeyboard(
  chatType?: string,
  botUsername?: string,
  projectId?: string
): InlineKeyboard | undefined {
  const inGroup = isGroupChat(chatType);

  if (inGroup) {
    const link = getTelegramMiniAppOpenLink(botUsername, projectId);
    if (!link) return undefined;
    return new InlineKeyboard().url("📋 Open Task Manager", link);
  }

  // Private chat: open the project picker (it remembers the last project).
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

/** Adds the user to the project bound to this group chat, if any. */
async function addMemberForChat(chatId: number, userId: number) {
  const project = await findProjectByChatId(chatId);
  if (!project) return;
  await prisma.projectMember.upsert({
    where: { projectId_userId: { projectId: project.id, userId } },
    create: { projectId: project.id, userId },
    update: {},
  });
}

/** Removes the user from the project bound to this group chat (keeps the OWNER row). */
async function removeMemberForChat(chatId: number, userId: number) {
  const project = await findProjectByChatId(chatId);
  if (!project) return;
  await prisma.projectMember.deleteMany({
    where: { projectId: project.id, userId, role: { not: "OWNER" } },
  });
}

async function replyOpenMiniApp(ctx: Context, intro: string) {
  const chat = ctx.chat;
  const project =
    chat && isGroupChat(chat.type) ? await findProjectByChatId(chat.id) : null;

  const keyboard = openTaskManagerKeyboard(chat?.type, ctx.me?.username, project?.id);

  if (!keyboard) {
    await ctx.reply(
      "Task Manager URL is not configured. Set NEXT_PUBLIC_APP_URL (and ensure the bot has a username for group links)."
    );
    return;
  }

  try {
    await ctx.reply(intro, { reply_markup: keyboard });
  } catch (err) {
    console.error("[bot] replyOpenMiniApp failed:", err);
    const fallback =
      getTelegramMiniAppOpenLink(ctx.me?.username, project?.id) ??
      getProjectWebAppUrl(project?.id);
    if (fallback) {
      await ctx.reply(`${intro}\n\nOpen: ${fallback}`);
    }
  }
}

const OPEN_IN_GROUP =
  "Tap the button below to open the task board in Telegram. You can also send /tasks anytime.";

const OPEN_IN_PRIVATE =
  "Welcome! Tap the button below to open your team's task board.";

async function handleOpenCommand(ctx: Context) {
  if (ctx.from) {
    await upsertFromTelegramUser(ctx.from);
    if (ctx.chat && isGroupChat(ctx.chat.type)) {
      await addMemberForChat(ctx.chat.id, ctx.from.id);
    }
  }

  const inGroup = isGroupChat(ctx.chat?.type);
  await replyOpenMiniApp(ctx, inGroup ? OPEN_IN_GROUP : OPEN_IN_PRIVATE);
}

bot.command("start", handleOpenCommand);
bot.command(["tasks", "app", "board"], handleOpenCommand);

bot.on("my_chat_member", async (ctx) => {
  const chat = ctx.chat;
  if (!chat || !isGroupChat(chat.type)) return;

  const was = ctx.myChatMember.old_chat_member.status;
  const now = ctx.myChatMember.new_chat_member.status;
  const joined =
    (was === "left" || was === "kicked") &&
    (now === "member" || now === "administrator");
  if (!joined) return;

  await replyOpenMiniApp(
    ctx,
    "Task Manager is connected to this group. Tap below to open the board, or send /tasks anytime."
  );
});

bot.on("chat_member", async (ctx) => {
  const member = ctx.chatMember.new_chat_member;
  const u = member.user;
  const status = member.status;

  if (u.is_bot) return;

  if (status === "left" || status === "kicked") {
    await removeMemberForChat(ctx.chat.id, u.id);
    return;
  }

  await upsertFromTelegramUser(u);
  await addMemberForChat(ctx.chat.id, u.id);
});

bot.on("message", async (ctx) => {
  const u = ctx.from;
  if (!u) return;

  await upsertFromTelegramUser(u);
  if (!u.is_bot && isGroupChat(ctx.chat.type)) {
    await addMemberForChat(ctx.chat.id, u.id);
  }
});

bot.catch((err) => {
  console.error("[bot] handler error:", err);
});
