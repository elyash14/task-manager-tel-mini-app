"use client";

import { useEffect, useState } from "react";

export interface AvatarUser {
  id: number;
  firstName: string;
  lastName?: string | null;
  photoUrl?: string | null;
}

interface UserAvatarProps {
  user: AvatarUser;
  size?: number;
  initData?: string;
  className?: string;
}

export function UserAvatar({ user, size = 32, initData = "", className = "" }: UserAvatarProps) {
  const [src, setSrc] = useState<string | null>(user.photoUrl ?? null);

  useEffect(() => {
    if (user.photoUrl) {
      setSrc(user.photoUrl);
      return;
    }
    if (!initData) return;

    fetch(`/api/users/${user.id}/photo`, {
      headers: { "x-telegram-init-data": initData },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { photoUrl?: string | null } | null) => {
        if (data?.photoUrl) setSrc(data.photoUrl);
      })
      .catch(() => {});
  }, [user.id, user.photoUrl, initData]);

  const initials = `${user.firstName[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase();

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full ${className}`}
      style={{ width: size, height: size }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          className="h-full w-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center font-bold text-white"
          style={{
            backgroundColor: "var(--tg-button)",
            fontSize: Math.max(10, size * 0.38),
          }}
        >
          {initials}
        </div>
      )}
    </div>
  );
}
