import { NextRequest, NextResponse } from "next/server";
import { NotificationScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { isProjectMember, sameUserId } from "@/lib/project-auth";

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

  const visible =
    n.scope === NotificationScope.BROADCAST
      ? await isProjectMember(n.projectId, user.id)
      : sameUserId(n.userId, user.id);
  if (!visible) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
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
