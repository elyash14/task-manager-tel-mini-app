import type { Project, ProjectRole } from "@prisma/client";
import { getProjectChatId } from "@/lib/project-telegram";

/** Shape returned to the client for a project the caller belongs to. */
export interface ProjectDto {
  id: string;
  name: string;
  role: ProjectRole;
  telegramLinked: boolean;
  createdAt: string;
}

export function toProjectDto(project: Project, role: ProjectRole): ProjectDto {
  return {
    id: project.id,
    name: project.name,
    role,
    telegramLinked: Boolean(getProjectChatId(project)),
    createdAt: project.createdAt.toISOString(),
  };
}

export const PROJECT_NAME_MAX = 80;

/** Trims and validates a project name; returns null when invalid. */
export function parseProjectName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name || name.length > PROJECT_NAME_MAX) return null;
  return name;
}
