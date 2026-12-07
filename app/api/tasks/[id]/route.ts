import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  hasRole,
  isProjectMember,
  requireTaskAccess,
  sameUserId,
} from "@/lib/project-auth";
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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireTaskAccess(request, id);
  if (!auth.ok) return auth.response;

  const task = await prisma.task.findUnique({
    where: { id },
    include: {
      assignee: true,
      createdBy: true,
      comments: { include: { author: true }, orderBy: { createdAt: "asc" } },
      attachments: { include: { uploadedBy: true } },
    },
  });

  if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(task);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireTaskAccess(request, id);
  if (!auth.ok) return auth.response;
  const { user: authUser, project, task: existing } = auth.ctx;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const title =
    body.title === undefined
      ? undefined
      : typeof body.title === "string"
        ? body.title.trim()
        : null;
  if (title === null || (body.title !== undefined && !title)) {
    return NextResponse.json({ error: "Invalid title" }, { status: 400 });
  }

  const description =
    body.description === undefined
      ? undefined
      : body.description === null
        ? null
        : typeof body.description === "string"
          ? body.description
          : "__invalid__";
  if (description === "__invalid__") {
    return NextResponse.json({ error: "Invalid description" }, { status: 400 });
  }

  const statusParsed =
    body.status === undefined ? undefined : parseTaskStatus(String(body.status));
  if (body.status != null && String(body.status).trim() && statusParsed === undefined) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const priorityParsed =
    body.priority === undefined ? undefined : parseTaskPriority(String(body.priority));
  if (
    body.priority != null &&
    String(body.priority).trim() &&
    priorityParsed === undefined
  ) {
    return NextResponse.json({ error: "Invalid priority" }, { status: 400 });
  }

  let labels: string[] | undefined;
  if (body.labels !== undefined) {
    if (!Array.isArray(body.labels)) {
      return NextResponse.json({ error: "labels must be an array" }, { status: 400 });
    }
    labels = body.labels.map((x) => String(x));
  }

  let assigneeId: number | null | undefined;
  if (body.assigneeId !== undefined) {
    if (body.assigneeId === null) {
      assigneeId = null;
    } else {
      const n =
        typeof body.assigneeId === "number"
          ? body.assigneeId
          : parseInt(String(body.assigneeId), 10);
      if (Number.isNaN(n)) {
        return NextResponse.json({ error: "Invalid assigneeId" }, { status: 400 });
      }
      assigneeId = n;
    }
  }

  let dueDate: Date | null | undefined;
  if (body.dueDate !== undefined) {
    if (body.dueDate === null || body.dueDate === "") {
      dueDate = null;
    } else {
      const d = new Date(String(body.dueDate));
      if (Number.isNaN(d.getTime())) {
        return NextResponse.json({ error: "Invalid dueDate" }, { status: 400 });
      }
      dueDate = d;
    }
  }

  if (
    assigneeId !== undefined &&
    assigneeId !== null &&
    !(await isProjectMember(project.id, assigneeId))
  ) {
    return NextResponse.json({ error: "Assignee is not a project member" }, { status: 400 });
  }

  const statusActuallyChanges =
    statusParsed !== undefined && statusParsed !== existing.status;

  let appendedSortOrder: number | undefined;
  if (statusActuallyChanges && statusParsed) {
    const maxOrder = await prisma.task.aggregate({
      where: { projectId: project.id, status: statusParsed },
      _max: { sortOrder: true },
    });
    appendedSortOrder = (maxOrder._max.sortOrder ?? -1) + 1;
  }

  const task = await prisma.task.update({
    where: { id },
    data: {
      ...(title !== undefined ? { title } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(statusParsed !== undefined ? { status: statusParsed } : {}),
      ...(priorityParsed !== undefined ? { priority: priorityParsed } : {}),
      ...(labels !== undefined ? { labels } : {}),
      ...(dueDate !== undefined ? { dueDate } : {}),
      ...(assigneeId !== undefined ? { assigneeId } : {}),
      ...(appendedSortOrder !== undefined ? { sortOrder: appendedSortOrder } : {}),
    },
    include: { assignee: true, createdBy: true },
  });

  const assigneeChanged = existing.assigneeId !== task.assigneeId;
  if (assigneeChanged) {
    const assigneeLabel = task.assignee
      ? task.assignee.username
        ? `@${escapeMarkdownV2(task.assignee.username)}`
        : escapeMarkdownV2(task.assignee.firstName)
      : "unassigned";

    await notifyProject(
      project,
      `📋 *${escapeMarkdownV2(task.title)}* assigned to ${assigneeLabel} by ${escapeMarkdownV2(authUser.first_name)}`
    );
  }

  const becameDone = existing.status !== "DONE" && task.status === "DONE";
  if (becameDone) {
    await notifyProject(
      project,
      `✅ *${escapeMarkdownV2(task.title)}* completed by ${escapeMarkdownV2(authUser.first_name)}`
    );
  }

  const statusChanged =
    statusParsed !== undefined && statusParsed !== existing.status;
  if (statusChanged && !becameDone) {
    await notifyProject(
      project,
      `🔄 *Task Status Updated*\n*${escapeMarkdownV2(task.title)}*\n${escapeMarkdownV2(existing.status)} → ${escapeMarkdownV2(task.status)}`
    );
  }

  const mentionTexts: string[] = [];
  if (title !== undefined) mentionTexts.push(title);
  if (description !== undefined && description !== null) mentionTexts.push(description);
  if (mentionTexts.length > 0) {
    await notifyMentionedUsers({
      projectId: project.id,
      texts: mentionTexts,
      taskTitle: task.title,
      taskId: task.id,
      mentionType: "MENTION_TASK",
      context: "mentioned in a task update",
      actorName: authUser.first_name,
      excludeUserId: authUser.id,
    });
  }

  const updateBits: string[] = [];
  if (assigneeChanged) updateBits.push("assignee updated");
  if (becameDone) updateBits.push("marked done");
  else if (statusChanged) updateBits.push(`status → ${task.status}`);
  if (title !== undefined) updateBits.push("title/details changed");
  await recordBroadcastNotification({
    projectId: project.id,
    type: NOTIFICATION_TYPES.TASK_UPDATED,
    title: task.title,
    body:
      updateBits.length > 0
        ? `${updateBits.join(", ")} · by ${authUser.first_name}`
        : `Updated by ${authUser.first_name}`,
    taskId: task.id,
  });

  if (
    assigneeChanged &&
    task.assigneeId &&
    !sameUserId(task.assigneeId, authUser.id)
  ) {
    await recordPersonalNotification({
      projectId: project.id,
      userId: task.assigneeId,
      type: NOTIFICATION_TYPES.TASK_ASSIGNED,
      title: "Task assigned to you",
      body: `"${task.title}" — by ${authUser.first_name}`,
      taskId: task.id,
    });
  }

  return NextResponse.json(task);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireTaskAccess(request, id);
  if (!auth.ok) return auth.response;
  const { user, project, membership, task: existing } = auth.ctx;

  if (!sameUserId(existing.createdById, user.id) && !hasRole(membership, "ADMIN")) {
    return NextResponse.json(
      { error: "Only the task creator or a project admin can delete this task" },
      { status: 403 }
    );
  }

  await recordBroadcastNotification({
    projectId: project.id,
    type: NOTIFICATION_TYPES.TASK_DELETED,
    title: "Task deleted",
    body: `"${existing.title}" — by ${user.first_name}`,
    taskId: id,
  });

  await prisma.task.delete({ where: { id } });

  await notifyProject(
    project,
    `🗑️ *Task Deleted*\n*${escapeMarkdownV2(existing.title)}*\nby ${escapeMarkdownV2(user.first_name)}`
  );

  return NextResponse.json({ success: true });
}
