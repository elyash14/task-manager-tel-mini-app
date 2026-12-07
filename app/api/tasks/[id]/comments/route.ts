import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hasRole, requireTaskAccess, sameUserId } from "@/lib/project-auth";
import { notifyMentionedUsers } from "@/lib/mentions";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireTaskAccess(request, id);
  if (!auth.ok) return auth.response;

  const comments = await prisma.comment.findMany({
    where: { taskId: id },
    include: { author: true },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json(comments);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireTaskAccess(request, id);
  if (!auth.ok) return auth.response;
  const { user, project, task } = auth.ctx;

  const { content } = await request.json();

  if (!content?.trim()) {
    return NextResponse.json({ error: "Content is required" }, { status: 400 });
  }

  const comment = await prisma.comment.create({
    data: { content: content.trim(), taskId: id, authorId: user.id },
    include: { author: true },
  });

  await notifyMentionedUsers({
    projectId: project.id,
    texts: [content],
    taskTitle: task.title,
    taskId: task.id,
    mentionType: "MENTION_COMMENT",
    context: "mentioned in a comment",
    actorName: user.first_name,
    excludeUserId: user.id,
  });

  return NextResponse.json(comment, { status: 201 });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireTaskAccess(request, id);
  if (!auth.ok) return auth.response;
  const { user, membership } = auth.ctx;

  const url = new URL(request.url);
  const commentId = url.searchParams.get("commentId");
  if (!commentId) {
    return NextResponse.json({ error: "commentId is required" }, { status: 400 });
  }

  const comment = await prisma.comment.findUnique({ where: { id: commentId } });
  if (!comment || comment.taskId !== id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!sameUserId(comment.authorId, user.id) && !hasRole(membership, "ADMIN")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.comment.delete({ where: { id: commentId } });
  return NextResponse.json({ success: true });
}
