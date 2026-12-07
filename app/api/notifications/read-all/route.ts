import { NextRequest, NextResponse } from "next/server";
import { NotificationScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireProjectMember } from "@/lib/project-auth";

/** Mark every visible unread notification of the current project read for the user */
export async function PATCH(request: NextRequest) {
  const auth = await requireProjectMember(request);
  if (!auth.ok) return auth.response;
  const { user, project } = auth.ctx;

  const unread = await prisma.notification.findMany({
    where: {
      projectId: project.id,
      OR: [
        { scope: NotificationScope.BROADCAST },
        { scope: NotificationScope.PERSONAL, userId: user.id },
      ],
      reads: { none: { userId: user.id } },
    },
    select: { id: true },
  });

  await prisma.notificationRead.createMany({
    data: unread.map((n) => ({
      notificationId: n.id,
      userId: user.id,
    })),
    skipDuplicates: true,
  });

  return NextResponse.json({ marked: unread.length });
}
