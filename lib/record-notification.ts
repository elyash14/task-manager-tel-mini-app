import { NotificationScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const NOTIFICATION_TYPES = {
  TASK_CREATED: "TASK_CREATED",
  TASK_UPDATED: "TASK_UPDATED",
  TASK_DELETED: "TASK_DELETED",
  TASK_ASSIGNED: "TASK_ASSIGNED",
  MENTION_TASK: "MENTION_TASK",
  MENTION_COMMENT: "MENTION_COMMENT",
  MENTION_ANNOUNCEMENT: "MENTION_ANNOUNCEMENT",
  GROUP_MANUAL_MESSAGE: "GROUP_MANUAL_MESSAGE",
  TASK_OVERDUE: "TASK_OVERDUE",
} as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES];

/** One broadcast row visible to every member of the project in the inbox feed. */
export async function recordBroadcastNotification(input: {
  projectId: string;
  type: NotificationType;
  title: string;
  body: string;
  taskId?: string | null;
}) {
  await prisma.notification.create({
    data: {
      scope: NotificationScope.BROADCAST,
      projectId: input.projectId,
      type: input.type,
      title: input.title,
      body: input.body,
      taskId: input.taskId ?? null,
    },
  });
}

/** Personal row for a single user (assignee, mentioned, etc.). */
export async function recordPersonalNotification(input: {
  projectId: string;
  userId: number | bigint;
  type: NotificationType;
  title: string;
  body: string;
  taskId?: string | null;
}) {
  await prisma.notification.create({
    data: {
      scope: NotificationScope.PERSONAL,
      projectId: input.projectId,
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      taskId: input.taskId ?? null,
    },
  });
}

export async function recordPersonalNotifications(
  userIds: Iterable<number | bigint>,
  input: Omit<
    Parameters<typeof recordPersonalNotification>[0],
    "userId"
  >
) {
  const unique = [...new Set([...userIds].map((id) => BigInt(id)))];
  if (unique.length === 0) return;
  await prisma.$transaction(
    unique.map((userId) =>
      prisma.notification.create({
        data: {
          scope: NotificationScope.PERSONAL,
          projectId: input.projectId,
          userId,
          type: input.type,
          title: input.title,
          body: input.body,
          taskId: input.taskId ?? null,
        },
      })
    )
  );
}
