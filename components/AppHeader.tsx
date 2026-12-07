"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Users, Bell, SendHorizontal, ClipboardList, Plus } from "lucide-react";
import { usePathname } from "next/navigation";
import { useApi, useProject } from "@/providers/ProjectProvider";

interface AppHeaderProps {
  initData: string;
  /** Home-only (filters toolbar) rendered before Members */
  toolbar?: ReactNode;
}

function navClasses(active: boolean) {
  const base =
    "relative flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium whitespace-nowrap sm:text-sm";
  return active
    ? `${base} ring-2 ring-[var(--tg-button)]/40 bg-[var(--tg-secondary-bg)]`
    : base;
}

const btnStyle = {
  backgroundColor: "var(--tg-secondary-bg)",
  color: "var(--tg-text)",
} as const;

export function AppHeader({ initData, toolbar }: AppHeaderProps) {
  const pathname = usePathname();
  const api = useApi();
  const { projectPath } = useProject();
  const [unread, setUnread] = useState<number | null>(null);

  useEffect(() => {
    api("/api/notifications")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { unreadCount?: number } | null) => {
        if (data?.unreadCount != null) setUnread(data.unreadCount);
      })
      .catch(() => {});
  }, [api, initData, pathname]);

  const isMembers = pathname === projectPath("/members");
  const isNotif = pathname === projectPath("/notifications");
  const isNotify = pathname === projectPath("/notify");

  return (
    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
      {toolbar}
      <Link href={projectPath("/members")} className={navClasses(isMembers)} style={btnStyle}>
        <Users size={14} className="shrink-0" />
        <span className="hidden sm:inline">Members</span>
      </Link>
      <Link href={projectPath("/notifications")} className={`relative ${navClasses(isNotif)}`} style={btnStyle}>
        <Bell size={14} className="shrink-0" />
        <span className="hidden sm:inline">Alerts</span>
        {typeof unread === "number" && unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex min-h-[14px] min-w-[14px] items-center justify-center rounded-full bg-[var(--tg-button)] px-0.5 text-[9px] font-bold leading-none text-[var(--tg-button-text)]">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Link>
      <Link
        href={projectPath()}
        className="flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--tg-link)] sm:text-sm md:hidden"
        aria-label="Tasks board"
      >
        <ClipboardList size={14} /> Tasks
      </Link>
      <Link href={projectPath("/notify")} className={`${navClasses(isNotify)} ml-auto sm:ml-0`} style={btnStyle}>
        <SendHorizontal size={14} className="shrink-0" />
        <span className="max-w-[5.5rem] truncate sm:max-w-none">Notify group</span>
      </Link>
    </div>
  );
}

/** FAB — show on task board home for new task */
export function CreateTaskFAB({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Create task"
      onClick={onClick}
      className="fixed bottom-6 right-5 z-[120] flex h-14 w-14 items-center justify-center rounded-full shadow-lg"
      style={{
        backgroundColor: "var(--tg-button)",
        color: "var(--tg-button-text)",
      }}
    >
      <Plus size={26} strokeWidth={2.5} />
    </button>
  );
}
