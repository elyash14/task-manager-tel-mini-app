import { NextRequest, NextResponse } from "next/server";
import type { TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireProjectMember } from "@/lib/project-auth";
import { parseTaskStatus } from "@/lib/task-validation";

const STATUSES: TaskStatus[] = ["TODO", "IN_PROGRESS", "DONE"];

/**
 * Persist column order after drag-and-drop. Body must partition every task id of the
 * current project exactly once.
 * { "columns": { "TODO": ["id"], "IN_PROGRESS": [], "DONE": ["..."] } }
 */
export async function POST(request: NextRequest) {
  const auth = await requireProjectMember(request);
  if (!auth.ok) return auth.response;
  const { project } = auth.ctx;

  let body: { columns?: Record<string, unknown> };
  try {
    body = (await request.json()) as { columns?: Record<string, unknown> };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.columns || typeof body.columns !== "object") {
    return NextResponse.json({ error: "columns is required" }, { status: 400 });
  }

  const updates: { id: string; status: TaskStatus; sortOrder: number }[] = [];
  const seen = new Set<string>();

  for (const statusKey of STATUSES) {
    const rawList = body.columns[statusKey];
    if (!Array.isArray(rawList)) {
      return NextResponse.json(
        { error: `columns.${statusKey} must be an array of task ids` },
        { status: 400 }
      );
    }

    const status = parseTaskStatus(statusKey);
    if (!status) {
      return NextResponse.json({ error: `unknown status column ${statusKey}` }, { status: 400 });
    }

    for (let i = 0; i < rawList.length; i++) {
      const id = String(rawList[i]);
      if (seen.has(id)) {
        return NextResponse.json({ error: `duplicate task id ${id}` }, { status: 400 });
      }
      seen.add(id);
      updates.push({ id, status, sortOrder: i });
    }
  }

  const allTasks = await prisma.task.findMany({
    where: { projectId: project.id },
    select: { id: true },
  });
  const dbIds = new Set(allTasks.map((t) => t.id));

  if (seen.size !== dbIds.size || seen.size !== updates.length) {
    return NextResponse.json(
      { error: "columns must list every task exactly once across all statuses" },
      { status: 400 }
    );
  }

  for (const id of seen) {
    if (!dbIds.has(id)) {
      return NextResponse.json({ error: `unknown task id ${id}` }, { status: 400 });
    }
  }

  await prisma.$transaction(
    updates.map((u) =>
      prisma.task.update({
        where: { id: u.id },
        data: { status: u.status, sortOrder: u.sortOrder },
      })
    )
  );

  return NextResponse.json({ ok: true });
}
