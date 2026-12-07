import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureDefaultMembership } from "@/lib/project-auth";
import { parseProjectName, PROJECT_NAME_MAX, toProjectDto } from "@/lib/project-dto";
import { upsertTelegramUser } from "@/lib/upsert-telegram-user";

const MAX_OWNED_PROJECTS = 20;

/** Projects the caller belongs to, ordered by name. */
export async function GET(request: NextRequest) {
  const user = getAuthUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await upsertTelegramUser(user);
  await ensureDefaultMembership(user.id);

  const memberships = await prisma.projectMember.findMany({
    where: { userId: user.id, project: { archivedAt: null } },
    include: { project: true },
    orderBy: { project: { name: "asc" } },
  });

  return NextResponse.json({
    projects: memberships.map((m) => toProjectDto(m.project, m.role)),
  });
}

/** Creates a personal project (not linked to a Telegram group) owned by the caller. */
export async function POST(request: NextRequest) {
  const user = getAuthUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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

  await upsertTelegramUser(user);

  const owned = await prisma.projectMember.count({
    where: { userId: user.id, role: "OWNER", project: { archivedAt: null } },
  });
  if (owned >= MAX_OWNED_PROJECTS) {
    return NextResponse.json(
      { error: `You can own at most ${MAX_OWNED_PROJECTS} projects` },
      { status: 400 }
    );
  }

  const project = await prisma.project.create({
    data: {
      name,
      createdById: user.id,
      members: { create: { userId: user.id, role: "OWNER" } },
    },
  });

  return NextResponse.json({ project: toProjectDto(project, "OWNER") }, { status: 201 });
}
