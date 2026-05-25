import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { upsertTelegramUser } from "@/lib/upsert-telegram-user";

export async function GET(request: NextRequest) {
  const user = getAuthUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await upsertTelegramUser(user);

  const members = await prisma.user.findMany({
    where: { isBot: false },
    orderBy: { firstName: "asc" },
  });

  return NextResponse.json(members);
}
