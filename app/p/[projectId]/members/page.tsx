"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { useUser } from "@/providers/TelegramProvider";
import { UserAvatar } from "@/components/UserAvatar";
import { useApi, useProject } from "@/providers/ProjectProvider";

interface Member {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string | null;
  isBot?: boolean;
}

export default function MembersPage() {
  const { initData, isReady } = useUser();
  const api = useApi();
  const { projectPath } = useProject();
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isReady) return;
    api("/api/members", { headers: { "x-telegram-init-data": initData } })
      .then(async (r) => {
        if (!r.ok) {
          setError("Could not load members.");
          setMembers([]);
          return;
        }
        const data = await r.json();
        setMembers(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        setError("Network error.");
        setMembers([]);
      });
  }, [initData, isReady]);

  if (!isReady) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-[var(--tg-hint)]">
        Loading…
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 border-b border-[var(--tg-hint)]/15 bg-[var(--tg-header-bg)] px-4 py-3">
        <div className="mx-auto flex max-w-xl flex-col gap-3 lg:max-w-lg">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={projectPath()}
              className="flex items-center gap-1 rounded-xl px-2 py-2 text-sm text-[var(--tg-link)]"
            >
              <ArrowLeft size={18} /> Board
            </Link>
            <h1 className="text-lg font-bold text-[var(--tg-text)]">Members</h1>
          </div>
          <AppHeader initData={initData} />
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-4 lg:max-w-lg">
        <p className="mb-4 text-xs text-[var(--tg-hint)]">
          Members of this project. People join when they write in the project&apos;s Telegram
          group (recorded by the bot webhook) or open the project from there.
        </p>
        {error && (
          <p className="mb-4 rounded-xl bg-[var(--tg-destructive)]/10 px-3 py-2 text-sm text-[var(--tg-text)]">
            {error}
          </p>
        )}
        <ul className="flex flex-col gap-2">
          {members.map((m) => (
            <li
              key={m.id}
              className="flex items-center gap-3 rounded-2xl border border-[var(--tg-hint)]/15 bg-[var(--tg-secondary-bg)] px-4 py-3"
            >
              <UserAvatar user={m} size={40} initData={initData} />
              <div className="min-w-0">
                <p className="font-medium text-[var(--tg-text)]">
                  {m.firstName} {m.lastName ?? ""}
                </p>
                {m.username && (
                  <p className="truncate text-xs text-[var(--tg-hint)]">@{m.username}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
        {members.length === 0 && !error && (
          <p className="text-center text-sm text-[var(--tg-hint)]">No members yet.</p>
        )}
      </main>
    </div>
  );
}
