"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useUser } from "@/providers/TelegramProvider";

interface Member {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  isBot?: boolean;
}

export default function MembersPage() {
  const { initData, isReady } = useUser();
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isReady) return;
    fetch("/api/members", { headers: { "x-telegram-init-data": initData } })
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
      <header className="border-b border-[var(--tg-hint)]/15 bg-[var(--tg-header-bg)] px-4 py-3">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-1 rounded-xl px-2 py-2 text-sm text-[var(--tg-link)]"
          >
            <ArrowLeft size={18} /> Board
          </Link>
          <h1 className="text-lg font-bold text-[var(--tg-text)]">Members</h1>
        </div>
      </header>
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-4">
        <p className="mb-4 text-xs text-[var(--tg-hint)]">
          Everyone who has opened this Mini App or created tasks is saved here. Others appear after
          they use the app the same way, or when your bot webhook records them (messages / joins in
          the group).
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
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                style={{ backgroundColor: "var(--tg-button)" }}
              >
                {m.firstName[0]}
                {m.lastName?.[0] ?? ""}
              </div>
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
