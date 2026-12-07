import { bot } from "@/lib/bot";
import { prisma } from "@/lib/prisma";

/**
 * Fetches the user's latest Telegram profile photo URL and caches it on User.photoUrl.
 */
export async function fetchAndCacheUserPhotoUrl(userId: number | bigint): Promise<string | null> {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { photoUrl: true },
  });
  if (existing?.photoUrl) return existing.photoUrl;

  if (!process.env.BOT_TOKEN) return null;

  try {
    const photos = await bot.api.getUserProfilePhotos(Number(userId), { limit: 1 });
    const fileId = photos.photos[0]?.[0]?.file_id;
    if (!fileId) return null;

    const file = await bot.api.getFile(fileId);
    if (!file.file_path) return null;

    const url = `https://api.telegram.org/file/bot${process.env.BOT_TOKEN}/${file.file_path}`;

    await prisma.user.update({
      where: { id: userId },
      data: { photoUrl: url },
    });

    return url;
  } catch {
    return null;
  }
}

export async function getUserPhotoUrl(userId: number | bigint): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { photoUrl: true },
  });
  if (user?.photoUrl) return user.photoUrl;
  return fetchAndCacheUserPhotoUrl(userId);
}
