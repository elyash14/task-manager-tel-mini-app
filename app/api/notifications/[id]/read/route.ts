import { NextRequest, NextResponse } from "next/server";
import { NotificationScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";

function canSeeNotification(
  scope: NotificationScope,
  userId: number,
  rowUserId: number | null
): boolean {
  return scope === NotificationScope.BROADCAST || rowUserId === userId;
}

/** Mark one notification read for current user — PATCH …/notifications/:id/read */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = getAuthUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const n = await prisma.notification.findUnique({ where: { id } });
  if (!n) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (!canSeeNotification(n.scope, user.id, n.userId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.notificationRead.upsert({
    where: {
      notificationId_userId: { notificationId: id, userId: user.id },
    },
    create: { notificationId: id, userId: user.id },
    update: {},
  });

  return NextResponse.json({ ok: true });
}
