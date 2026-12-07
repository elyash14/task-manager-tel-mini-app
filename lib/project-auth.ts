import { NextResponse } from "next/server";
import type { Project, ProjectMember, ProjectRole, Task } from "@prisma/client";
import { getAuthUser, type TelegramUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DEFAULT_PROJECT_ID } from "@/lib/project-telegram";
import { telegramRoleInProjectChat } from "@/lib/project-sync";
import { upsertTelegramUser } from "@/lib/upsert-telegram-user";

export interface ProjectContext {
  user: TelegramUser;
  project: Project;
  membership: ProjectMember;
}

export type AuthResult<T> = { ok: true; ctx: T } | { ok: false; response: NextResponse };

const ROLE_RANK: Record<ProjectRole, number> = { MEMBER: 0, ADMIN: 1, OWNER: 2 };

function fail(status: number, error: string): { ok: false; response: NextResponse } {
  return { ok: false, response: NextResponse.json({ error }, { status }) };
}

/**
 * Phase 1 compatibility: anyone authenticated can join the default project
 * (this is how the single-project app behaved). Set DEFAULT_PROJECT_AUTO_JOIN=false
 * to require membership via the Telegram group instead.
 */
function defaultProjectAutoJoin(): boolean {
  return process.env.DEFAULT_PROJECT_AUTO_JOIN?.trim().toLowerCase() !== "false";
}

/** Project id requested by the client (`x-project-id` header), else the default project. */
export function getRequestedProjectId(request: Request): string {
  return request.headers.get("x-project-id")?.trim() || DEFAULT_PROJECT_ID;
}

/**
 * Adds the user to the default project when open auto-join is enabled, so it
 * shows up in their project list (same rule as requireProjectMember).
 */
export async function ensureDefaultMembership(userId: number | bigint): Promise<void> {
  if (!defaultProjectAutoJoin()) return;
  const project = await prisma.project.findUnique({
    where: { id: DEFAULT_PROJECT_ID },
    select: { id: true, archivedAt: true },
  });
  if (!project || project.archivedAt) return;
  await prisma.projectMember.upsert({
    where: { projectId_userId: { projectId: project.id, userId: BigInt(userId) } },
    create: { projectId: project.id, userId: BigInt(userId) },
    update: {},
  });
}

async function loadMembership(
  user: TelegramUser,
  projectId: string
): Promise<AuthResult<ProjectContext>> {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project || project.archivedAt) return fail(404, "Project not found");

  let membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: user.id } },
  });

  if (!membership && project.id === DEFAULT_PROJECT_ID && defaultProjectAutoJoin()) {
    membership = await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId, userId: user.id } },
      create: { projectId, userId: user.id },
      update: {},
    });
  }

  // Not recorded yet, but maybe in the project's Telegram group (e.g. opened the
  // board from the group link before ever writing there): ask Telegram.
  if (!membership) {
    const role = await telegramRoleInProjectChat(project, user.id);
    if (role) {
      membership = await prisma.projectMember.upsert({
        where: { projectId_userId: { projectId, userId: user.id } },
        create: { projectId, userId: user.id, role },
        update: {},
      });
    }
  }

  if (!membership) return fail(403, "You are not a member of this project");
  return { ok: true, ctx: { user, project, membership } };
}

/**
 * Authenticates the Telegram user, keeps their User row fresh, and checks they
 * belong to the project (explicit id, else `x-project-id`, else the default project).
 */
export async function requireProjectMember(
  request: Request,
  options: { projectId?: string; minRole?: ProjectRole } = {}
): Promise<AuthResult<ProjectContext>> {
  const user = getAuthUser(request);
  if (!user) return fail(401, "Unauthorized");

  await upsertTelegramUser(user);

  const result = await loadMembership(user, options.projectId ?? getRequestedProjectId(request));
  if (!result.ok) return result;

  if (options.minRole && !hasRole(result.ctx.membership, options.minRole)) {
    return fail(403, "Insufficient project role");
  }
  return result;
}

/**
 * Loads a task and checks the caller belongs to the task's project.
 * Non-members get 404 so task ids from other projects are not revealed.
 */
export async function requireTaskAccess(
  request: Request,
  taskId: string
): Promise<AuthResult<ProjectContext & { task: Task }>> {
  const user = getAuthUser(request);
  if (!user) return fail(401, "Unauthorized");

  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) return fail(404, "Not found");

  await upsertTelegramUser(user);

  const result = await loadMembership(user, task.projectId);
  if (!result.ok) {
    return result.response.status === 403 ? fail(404, "Not found") : result;
  }
  return { ok: true, ctx: { ...result.ctx, task } };
}

/** True when the membership's role is at least `minRole`. */
export function hasRole(membership: Pick<ProjectMember, "role">, minRole: ProjectRole): boolean {
  return ROLE_RANK[membership.role] >= ROLE_RANK[minRole];
}

/** True when `userId` is a member of the project (used to validate assignees). */
export async function isProjectMember(projectId: string, userId: number | bigint): Promise<boolean> {
  const m = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: BigInt(userId) } },
    select: { userId: true },
  });
  return m != null;
}

/** Compares Telegram ids that may be number or bigint. */
export function sameUserId(
  a: number | bigint | null | undefined,
  b: number | bigint | null | undefined
): boolean {
  if (a == null || b == null) return false;
  return BigInt(a) === BigInt(b);
}
