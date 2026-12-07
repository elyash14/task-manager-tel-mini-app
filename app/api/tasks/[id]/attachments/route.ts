import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hasRole, requireTaskAccess, sameUserId } from "@/lib/project-auth";
import { uploadToTelegram, getTelegramFileUrl } from "@/lib/telegram-files";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireTaskAccess(request, id);
  if (!auth.ok) return auth.response;

  const attachments = await prisma.attachment.findMany({
    where: { taskId: id },
    include: { uploadedBy: true },
    orderBy: { createdAt: "asc" },
  });

  // Resolve Telegram URLs
  const withUrls = await Promise.all(
    attachments.map(async (att) => {
      let url: string | null = null;
      try {
        url = await getTelegramFileUrl(att.fileId);
      } catch {
        url = null;
      }
      return { ...att, url };
    })
  );

  return NextResponse.json(withUrls);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireTaskAccess(request, id);
  if (!auth.ok) return auth.response;
  const { user, project, task } = auth.ctx;

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

  const buffer = Buffer.from(await file.arrayBuffer());
  let fileId: string;
  try {
    fileId = await uploadToTelegram(project, buffer, file.name, file.type, task.title);
  } catch (err) {
    console.error("Attachment upload failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500 }
    );
  }

  const attachment = await prisma.attachment.create({
    data: {
      fileId,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type,
      taskId: id,
      uploadedById: user.id,
    },
    include: { uploadedBy: true },
  });

  return NextResponse.json(attachment, { status: 201 });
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
  const attachmentId = url.searchParams.get("attachmentId");
  if (!attachmentId) {
    return NextResponse.json({ error: "attachmentId is required" }, { status: 400 });
  }

  const att = await prisma.attachment.findUnique({ where: { id: attachmentId } });
  if (!att || att.taskId !== id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (!sameUserId(att.uploadedById, user.id) && !hasRole(membership, "ADMIN")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.attachment.delete({ where: { id: attachmentId } });
  return NextResponse.json({ success: true });
}
