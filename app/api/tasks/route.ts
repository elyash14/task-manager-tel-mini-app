import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isProjectMember, requireProjectMember } from "@/lib/project-auth";
import { notifyMentionedUsers } from "@/lib/mentions";
import { escapeMarkdownV2, notifyProject } from "@/lib/notify";
import {
  NOTIFICATION_TYPES,
  recordBroadcastNotification,
  recordPersonalNotification,
} from "@/lib/record-notification";
import {
  parseTaskPriority,
  parseTaskStatus,
} from "@/lib/task-validation";

function parseDueAfter(raw: string | null): Date | null {
  const s = raw?.trim();
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseDueBefore(raw: string | null): Date | null {
  const s = raw?.trim();
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T23:59:59.999Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function GET(request: NextRequest) {
  const auth = await requireProjectMember(request);
  if (!auth.ok) return auth.response;
  const { project } = auth.ctx;

  const { searchParams } = new URL(request.url);

  const statusRaw = searchParams.get("status");
  const parsedStatus = statusRaw ? parseTaskStatus(statusRaw) : undefined;
  if (statusRaw?.trim() && parsedStatus === undefined) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const priorityRaw = searchParams.get("priority");
  const parsedPriority = priorityRaw ? parseTaskPriority(priorityRaw) : undefined;
  if (priorityRaw?.trim() && parsedPriority === undefined) {
    return NextResponse.json({ error: "Invalid priority" }, { status: 400 });
  }

  const assigneeParam = searchParams.get("assigneeId");
  const assigneeId =
    assigneeParam && assigneeParam.trim() !== ""
      ? parseInt(assigneeParam, 10)
      : undefined;
  if (assigneeParam?.trim() && Number.isNaN(assigneeId!)) {
    return NextResponse.json({ error: "Invalid assigneeId" }, { status: 400 });
  }

  const labelRaw = searchParams.get("label")?.trim();
  if (labelRaw && labelRaw.length > 64) {
    return NextResponse.json({ error: "Invalid label" }, { status: 400 });
  }

  const dueAfter = parseDueAfter(searchParams.get("dueAfter"));
  const dueBefore = parseDueBefore(searchParams.get("dueBefore"));
  if (searchParams.get("dueAfter")?.trim() && !dueAfter) {
    return NextResponse.json({ error: "Invalid dueAfter" }, { status: 400 });
  }
  if (searchParams.get("dueBefore")?.trim() && !dueBefore) {
    return NextResponse.json({ error: "Invalid dueBefore" }, { status: 400 });
  }

  const dueDateFilter: { gte?: Date; lte?: Date } = {};
  if (dueAfter) dueDateFilter.gte = dueAfter;
  if (dueBefore) dueDateFilter.lte = dueBefore;

  const tasks = await prisma.task.findMany({
    where: {
      projectId: project.id,
      ...(parsedStatus ? { status: parsedStatus } : {}),
      ...(assigneeId ? { assigneeId } : {}),
      ...(parsedPriority ? { priority: parsedPriority } : {}),
      ...(labelRaw ? { labels: { has: labelRaw } } : {}),
      ...(Object.keys(dueDateFilter).length > 0
        ? { dueDate: dueDateFilter }
        : {}),
    },
    include: {
      assignee: true,
      createdBy: true,
      _count: { select: { comments: true, attachments: true } },
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json(tasks);
}

export async function POST(request: NextRequest) {
  const auth = await requireProjectMember(request);
  if (!auth.ok) return auth.response;
  const { user, project } = auth.ctx;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  const description =
    body.description === undefined || body.description === null
      ? undefined
      : typeof body.description === "string"
        ? body.description
        : null;
  if (description === null) {
    return NextResponse.json({ error: "Invalid description" }, { status: 400 });
  }

  const statusParsed =
    body.status === undefined || body.status === null
      ? undefined
      : parseTaskStatus(String(body.status));
  if (body.status != null && String(body.status).trim() && !statusParsed) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const priorityParsed =
    body.priority === undefined || body.priority === null
      ? undefined
      : parseTaskPriority(String(body.priority));
  if (body.priority != null && String(body.priority).trim() && !priorityParsed) {
    return NextResponse.json({ error: "Invalid priority" }, { status: 400 });
  }

  let labels: string[] = [];
  if (body.labels !== undefined) {
    if (!Array.isArray(body.labels)) {
      return NextResponse.json({ error: "labels must be an array" }, { status: 400 });
    }
    labels = body.labels.map((x) => String(x));
  }

  let assigneeId: number | undefined;
  if (body.assigneeId !== undefined && body.assigneeId !== null) {
    const n = typeof body.assigneeId === "number" ? body.assigneeId : parseInt(String(body.assigneeId), 10);
    if (Number.isNaN(n)) {
      return NextResponse.json({ error: "Invalid assigneeId" }, { status: 400 });
    }
    assigneeId = n;
  }

  let dueDate: Date | undefined;
  if (body.dueDate) {
    const d = new Date(String(body.dueDate));
    if (Number.isNaN(d.getTime())) {
      return NextResponse.json({ error: "Invalid dueDate" }, { status: 400 });
    }
    dueDate = d;
  }

  if (assigneeId !== undefined && !(await isProjectMember(project.id, assigneeId))) {
    return NextResponse.json({ error: "Assignee is not a project member" }, { status: 400 });
  }

  const targetStatus = statusParsed ?? "TODO";
  const maxOrder = await prisma.task.aggregate({
    where: { projectId: project.id, status: targetStatus },
    _max: { sortOrder: true },
  });
  const nextSortOrder = (maxOrder._max.sortOrder ?? -1) + 1;

  const task = await prisma.task.create({
    data: {
      projectId: project.id,
      title,
      description,
      status: targetStatus,
      sortOrder: nextSortOrder,
      priority: priorityParsed ?? "MEDIUM",
      labels,
      dueDate,
      assigneeId,
      createdById: user.id,
    },
    include: { assignee: true, createdBy: true },
  });

  await notifyProject(
    project,
    `📋 *New Task Created*\n*${escapeMarkdownV2(title)}*\nby ${escapeMarkdownV2(user.first_name)}`
  );

  await recordBroadcastNotification({
    projectId: project.id,
    type: NOTIFICATION_TYPES.TASK_CREATED,
    title: `New task: ${title}`,
    body: `Created by ${user.first_name}`,
    taskId: task.id,
  });

  if (assigneeId && assigneeId !== user.id) {
    await recordPersonalNotification({
      projectId: project.id,
      userId: assigneeId,
      type: NOTIFICATION_TYPES.TASK_ASSIGNED,
      title: "Task assigned to you",
      body: `"${title}" — by ${user.first_name}`,
      taskId: task.id,
    });
  }

  await notifyMentionedUsers({
    projectId: project.id,
    texts: [title, description ?? ""],
    taskTitle: title,
    taskId: task.id,
    mentionType: "MENTION_TASK",
    context: "mentioned in a new task",
    actorName: user.first_name,
    excludeUserId: user.id,
  });

  return NextResponse.json(task, { status: 201 });
}
