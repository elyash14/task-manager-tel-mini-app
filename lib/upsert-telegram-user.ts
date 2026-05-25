import type { TelegramUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** Keeps User in sync for anyone authenticated via the Mini App API. */
export async function upsertTelegramUser(user: TelegramUser): Promise<void> {
  await prisma.user.upsert({
    where: { id: user.id },
    update: {
      username: user.username ?? undefined,
      firstName: user.first_name,
      lastName: user.last_name ?? undefined,
      isBot: user.is_bot ?? false,
      ...(user.photo_url ? { photoUrl: user.photo_url } : {}),
    },
    create: {
      id: user.id,
      username: user.username,
      firstName: user.first_name,
      lastName: user.last_name ?? "",
      isBot: user.is_bot ?? false,
      photoUrl: user.photo_url ?? undefined,
    },
  });
}
