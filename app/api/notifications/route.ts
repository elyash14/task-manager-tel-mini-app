import { NextRequest, NextResponse } from "next/server";
import { NotificationScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireProjectMember } from "@/lib/project-auth";
import { notifyMentionedUsers } from "@/lib/mentions";
import { notifyProject } from "@/lib/notify";
import {
  NOTIFICATION_TYPES,
  recordBroadcastNotification,
} from "@/lib/record-notification";

export async function GET(request: NextRequest) {
  const auth = await requireProjectMember(request);
  if (!auth.ok) return auth.response;
  const { user, project } = auth.ctx;

  const filter = request.nextUrl.searchParams.get("filter") ?? "all";
  const unreadOnly = filter === "unread";

  const items = await prisma.notification.findMany({
    where: {
      projectId: project.id,
      OR: [
        { scope: NotificationScope.BROADCAST },
        {
          scope: NotificationScope.PERSONAL,
          userId: user.id,
        },
      ],
      ...(unreadOnly ? { reads: { none: { userId: user.id } } } : {}),
    },
    include: {
      reads: {
        where: { userId: user.id },
        take: 1,
      },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  const rows = items.map((n) => ({
    id: n.id,
    scope: n.scope,
    type: n.type,
    title: n.title,
    body: n.body,
    taskId: n.taskId,
    createdAt: n.createdAt.toISOString(),
    read: n.reads.length > 0,
  }));

  const totalUnread = await prisma.notification.count({
    where: {
      projectId: project.id,
      OR: [
        { scope: NotificationScope.BROADCAST },
        { scope: NotificationScope.PERSONAL, userId: user.id },
      ],
      reads: { none: { userId: user.id } },
    },
  });

  return NextResponse.json({ notifications: rows, unreadCount: totalUnread });
}

export async function POST(request: NextRequest) {
  const auth = await requireProjectMember(request);
  if (!auth.ok) return auth.response;
  const { user, project } = auth.ctx;

  const { message } = await request.json();
  if (!message?.trim()) {
    return NextResponse.json({ error: "Message is required" }, { status: 400 });
  }

  await notifyProject(project, message);

  await notifyMentionedUsers({
    projectId: project.id,
    texts: [message],
    taskTitle: "Group announcement",
    mentionType: "MENTION_ANNOUNCEMENT",
    context: "mentioned in a group announcement",
    actorName: user.first_name,
    excludeUserId: user.id,
  });

  await recordBroadcastNotification({
    projectId: project.id,
    type: NOTIFICATION_TYPES.GROUP_MANUAL_MESSAGE,
    title: `Message from ${user.first_name}`,
    body: message.slice(0, 1900),
  });

  return NextResponse.json({ success: true });
}
