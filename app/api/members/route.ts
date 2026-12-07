import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireProjectMember } from "@/lib/project-auth";

export async function GET(request: NextRequest) {
  const auth = await requireProjectMember(request);
  if (!auth.ok) return auth.response;
  const { project } = auth.ctx;

  const members = await prisma.user.findMany({
    where: {
      isBot: false,
      projectMemberships: { some: { projectId: project.id } },
    },
    orderBy: { firstName: "asc" },
  });

  return NextResponse.json(members);
}
