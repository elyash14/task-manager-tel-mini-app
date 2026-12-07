import { NextRequest, NextResponse } from "next/server";
import { bot } from "@/lib/bot";
import { getMiniAppUrl } from "@/lib/mini-app-url";
import { registerTelegramWebhook } from "@/lib/register-telegram-webhook";
import "@/lib/bot-handlers";

/**
 * One-time setup: bot menu button + command hints.
 * Protect with CRON_SECRET (same as cron route) or call only from your machine.
 */
export async function POST(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (process.env.NODE_ENV === "production") {
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = getMiniAppUrl();
  if (!url) {
    return NextResponse.json(
      { error: "NEXT_PUBLIC_APP_URL is not set" },
      { status: 400 }
    );
  }

  if (!process.env.BOT_TOKEN) {
    return NextResponse.json({ error: "BOT_TOKEN is not set" }, { status: 400 });
  }

  try {
    await bot.api.setChatMenuButton({
      menu_button: {
        type: "web_app",
        text: "📋 Tasks",
        web_app: { url },
      },
    });

    await bot.api.setMyCommands([
      { command: "tasks", description: "Open task board" },
      { command: "start", description: "Open task manager" },
      {
        command: "settopic",
        description: "Admins: use this forum topic for notifications or files",
      },
    ]);

    const webhook = await registerTelegramWebhook(bot.api, {
      dropPendingUpdates: true,
    });

    const me = await bot.api.getMe();
    const botUsername = me.username;
    const shortName = process.env.TELEGRAM_MINI_APP_SHORT_NAME?.trim();

    return NextResponse.json({
      ok: true,
      menuButtonUrl: url,
      webhookUrl: webhook.url,
      webhookRegistered: true,
      hasMainWebApp: me.has_main_web_app ?? false,
      commands: ["/tasks", "/start"],
      groupHint: botUsername
        ? `In your group, send /tasks@${botUsername} (not /stasks). Privacy mode off helps plain /tasks.`
        : "Send /tasks in the group to get the open button.",
      directLink: botUsername
        ? shortName
          ? `https://t.me/${botUsername}/${shortName}`
          : `https://t.me/${botUsername}?startapp`
        : null,
      miniAppShortNameHint: me.has_main_web_app
        ? null
        : "Set TELEGRAM_MINI_APP_SHORT_NAME to your BotFather Mini App short name, or configure a Main Mini App in BotFather.",
    });
  } catch (err) {
    console.error("Bot setup failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Setup failed" },
      { status: 500 }
    );
  }
}
