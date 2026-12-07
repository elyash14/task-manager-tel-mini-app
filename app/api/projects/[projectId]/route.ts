import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireProjectMember } from "@/lib/project-auth";
import { parseProjectName, PROJECT_NAME_MAX, toProjectDto } from "@/lib/project-dto";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string }> }
) {
  const { projectId } = await params;
  const auth = await requireProjectMember(request, { projectId });
  if (!auth.ok) return auth.response;
  const { project, membership } = auth.ctx;

  return NextResponse.json({ project: toProjectDto(project, membership.role) });
}

/** Rename a project — admins and owners only. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string }> }
) {
  const { projectId } = await params;
  const auth = await requireProjectMember(request, { projectId, minRole: "ADMIN" });
  if (!auth.ok) return auth.response;
  const { membership } = auth.ctx;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = parseProjectName(body.name);
  if (!name) {
    return NextResponse.json(
      { error: `name is required (max ${PROJECT_NAME_MAX} characters)` },
      { status: 400 }
    );
  }

  const project = await prisma.project.update({
    where: { id: projectId },
    data: { name },
  });

  return NextResponse.json({ project: toProjectDto(project, membership.role) });
}
