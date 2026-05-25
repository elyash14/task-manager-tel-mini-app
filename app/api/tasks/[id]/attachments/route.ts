import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { upsertTelegramUser } from "@/lib/upsert-telegram-user";
import { uploadToTelegram, getTelegramFileUrl } from "@/lib/telegram-files";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = getAuthUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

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
  const user = getAuthUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const task = await prisma.task.findUnique({
    where: { id },
    select: { title: true },
  });
  if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 });

  await upsertTelegramUser(user);

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

  const buffer = Buffer.from(await file.arrayBuffer());
  let fileId: string;
  try {
    fileId = await uploadToTelegram(buffer, file.name, file.type, task.title);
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
  const user = getAuthUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(request.url);
  const attachmentId = url.searchParams.get("attachmentId");
  if (!attachmentId) {
    return NextResponse.json({ error: "attachmentId is required" }, { status: 400 });
  }

  const att = await prisma.attachment.findUnique({ where: { id: attachmentId } });
  if (!att) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (att.uploadedById !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.attachment.delete({ where: { id: attachmentId } });
  return NextResponse.json({ success: true });
}
