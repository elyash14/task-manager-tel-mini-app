import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUserPhotoUrl } from "@/lib/telegram-avatar";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = getAuthUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!/^\d{1,19}$/.test(id)) {
    return NextResponse.json({ error: "Invalid user id" }, { status: 400 });
  }
  const userId = BigInt(id);

  // Only reveal photos of yourself or people you share a project with.
  if (userId !== BigInt(user.id)) {
    const shared = await prisma.projectMember.findFirst({
      where: {
        userId,
        project: { members: { some: { userId: user.id } } },
      },
      select: { projectId: true },
    });
    if (!shared) return NextResponse.json({ photoUrl: null });
  }

  const photoUrl = await getUserPhotoUrl(userId);
  return NextResponse.json({ photoUrl });
}
