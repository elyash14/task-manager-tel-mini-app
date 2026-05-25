import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { webhookCallback } from "grammy";
import { bot } from "@/lib/bot";

// Handle chat_member and message updates to keep user DB in sync
bot.on("chat_member", async (ctx) => {
  const member = ctx.chatMember.new_chat_member;
  const u = member.user;
  const status = member.status;

  if (status === "left" || status === "kicked") return;

  await prisma.user.upsert({
    where: { id: u.id },
    update: {
      username: u.username,
      firstName: u.first_name,
      lastName: u.last_name,
      isBot: u.is_bot,
    },
    create: {
      id: u.id,
      username: u.username,
      firstName: u.first_name,
      lastName: u.last_name,
      isBot: u.is_bot,
    },
  });
});

bot.on("message", async (ctx) => {
  const u = ctx.from;
  if (!u) return;

  await prisma.user.upsert({
    where: { id: u.id },
    update: {
      username: u.username,
      firstName: u.first_name,
      lastName: u.last_name,
      isBot: u.is_bot,
    },
    create: {
      id: u.id,
      username: u.username,
      firstName: u.first_name,
      lastName: u.last_name,
      isBot: u.is_bot,
    },
  });
});

const handler = webhookCallback(bot, "std/http");

export async function POST(request: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret) {
    const header = request.headers.get("x-telegram-bot-api-secret-token");
    if (header !== secret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    return await handler(request);
  } catch (err) {
    console.error("Webhook error:", err);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
