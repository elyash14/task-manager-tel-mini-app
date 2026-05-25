import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { escapeMarkdownV2, notifyGroup } from "@/lib/notify";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (process.env.NODE_ENV === "production") {
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();

  const overdueTasks = await prisma.task.findMany({
    where: {
      dueDate: { lt: now },
      status: { not: "DONE" },
    },
    include: { assignee: true },
  });

  if (overdueTasks.length === 0) {
    return NextResponse.json({ notified: 0 });
  }

  const lines = overdueTasks.map(
    (t) =>
      `• *${escapeMarkdownV2(t.title)}*${t.assignee ? ` \\(${escapeMarkdownV2(t.assignee.firstName)}\\)` : ""}`
  );

  await notifyGroup(
    `⏰ *Overdue Tasks \\(${overdueTasks.length}\\)*\n${lines.join("\n")}`
  );

  return NextResponse.json({ notified: overdueTasks.length });
}
