import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { escapeMarkdownV2, notifyProject } from "@/lib/notify";
import {
  NOTIFICATION_TYPES,
  recordBroadcastNotification,
} from "@/lib/record-notification";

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
      project: { archivedAt: null },
    },
    include: { assignee: true, project: true },
    orderBy: { dueDate: "asc" },
  });

  if (overdueTasks.length === 0) {
    return NextResponse.json({ notified: 0, projects: 0 });
  }

  // One summary per project, sent to that project's group.
  const byProject = new Map<string, typeof overdueTasks>();
  for (const t of overdueTasks) {
    const list = byProject.get(t.projectId) ?? [];
    list.push(t);
    byProject.set(t.projectId, list);
  }

  for (const [projectId, tasks] of byProject) {
    const project = tasks[0].project;

    const lines = tasks.map(
      (t) =>
        `• *${escapeMarkdownV2(t.title)}*${t.assignee ? ` \\(${escapeMarkdownV2(t.assignee.firstName)}\\)` : ""}`
    );

    await notifyProject(
      project,
      `⏰ *Overdue Tasks \\(${tasks.length}\\)*\n${lines.join("\n")}`
    );

    const plainTitles = tasks.map((t) => t.title).join("; ");
    await recordBroadcastNotification({
      projectId,
      type: NOTIFICATION_TYPES.TASK_OVERDUE,
      title: `${tasks.length} overdue task(s)`,
      body: plainTitles.slice(0, 1900),
    });
  }

  return NextResponse.json({ notified: overdueTasks.length, projects: byProject.size });
}
