import { NextRequest, NextResponse } from "next/server";
import { NotificationScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";

/** Mark every visible unread notification read for current user */
export async function PATCH(request: NextRequest) {
  const user = getAuthUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const unread = await prisma.notification.findMany({
    where: {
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
