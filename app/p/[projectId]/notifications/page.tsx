"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Bell,
  BellDot,
  CheckCheck,
  Settings2,
} from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { useUser } from "@/providers/TelegramProvider";
import { useApi, useProject } from "@/providers/ProjectProvider";
import { useRouter } from "next/navigation";

interface NotifRow {
  id: string;
  scope: string;
  type: string;
  title: string;
  body: string;
  taskId: string | null;
  createdAt: string;
  read: boolean;
}

function relativeTime(iso: string): string {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return d.toLocaleDateString();
}

export default function NotificationsPage() {
  const { initData, isReady } = useUser();
  const api = useApi();
  const router = useRouter();
  const { projectPath } = useProject();
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [rows, setRows] = useState<NotifRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const headers = useMemo(
    () => ({ "x-telegram-init-data": initData }),
    [initData]
  );

  const load = useCallback(async () => {
    if (!isReady) return;
    setLoading(true);
    setError(null);
    const q = tab === "unread" ? "?filter=unread" : "";
    try {
      const res = await api(`/api/notifications${q}`, { headers });
      if (!res.ok) {
        setError("Could not load notifications.");
        setRows([]);
        return;
      }
      const data = (await res.json()) as {
        notifications: NotifRow[];
        unreadCount: number;
      };
      setRows(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      setError("Network error.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [api, headers, isReady, tab]);

  useEffect(() => {
    void load();
  }, [load]);

  async function markRead(id: string) {
    await api(`/api/notifications/${id}/read`, {
      method: "PATCH",
      headers,
    });
    void load();
  }

  async function markAllRead() {
    await api("/api/notifications/read-all", {
      method: "PATCH",
      headers,
    });
    void load();
  }

  async function onOpenRow(row: NotifRow) {
    if (!row.read) await markRead(row.id);
    if (!row.taskId) return;

    router.push(projectPath(`?task=${encodeURIComponent(row.taskId)}`));
  }

  if (!isReady) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-[var(--tg-hint)]">
        Loading…
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="sticky top-0 z-30 shrink-0 border-b border-[var(--tg-hint)]/15 bg-[var(--tg-header-bg)] px-4 py-3">
        <div className="mx-auto flex max-w-xl flex-col gap-3">
          <div className="flex items-center gap-3">
          <Link
            href={projectPath()}
            className="rounded-full p-2 text-[var(--tg-text)] hover:bg-[var(--tg-secondary-bg)]"
            aria-label="Back"
          >
            <ArrowLeft size={20} />
          </Link>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-[var(--tg-text)]">
                Notifications
              </h1>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[var(--tg-button)] px-2 py-0.5 text-xs font-semibold text-[var(--tg-button-text)]">
                  {unreadCount}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--tg-hint)]">Personal + group activity</p>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="flex items-center gap-1 rounded-xl px-2 py-2 text-xs font-medium text-[var(--tg-link)]"
              title="Mark all read"
            >
              <CheckCheck size={16} /> All read
            </button>
          )}
          </div>
          <AppHeader initData={initData} />
          <div className="flex gap-1 rounded-xl bg-[var(--tg-secondary-bg)] p-1">
          <button
            type="button"
            onClick={() => setTab("all")}
            className="flex flex-1 items-center justify-center gap-1 rounded-lg py-2 text-sm font-medium"
            style={{
              backgroundColor: tab === "all" ? "var(--tg-button)" : "transparent",
              color: tab === "all" ? "var(--tg-button-text)" : "var(--tg-hint)",
            }}
          >
            <Bell size={14} /> All
          </button>
          <button
            type="button"
            onClick={() => setTab("unread")}
            className="flex flex-1 items-center justify-center gap-1 rounded-lg py-2 text-sm font-medium"
            style={{
              backgroundColor: tab === "unread" ? "var(--tg-button)" : "transparent",
              color: tab === "unread" ? "var(--tg-button-text)" : "var(--tg-hint)",
            }}
          >
            <BellDot size={14} /> Unread
          </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-xl flex-1 overflow-auto px-4 py-4">
        {error && (
          <div
            className="mb-4 rounded-xl border border-[var(--tg-destructive)]/35 bg-[var(--tg-destructive)]/10 px-4 py-3 text-sm text-[var(--tg-text)]"
            role="alert"
          >
            {error}
          </div>
        )}

        {loading ? (
          <p className="py-8 text-center text-sm text-[var(--tg-hint)]">Loading…</p>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center text-sm text-[var(--tg-hint)]">
            <Settings2 size={28} strokeWidth={1.5} className="opacity-40" />
            <p>
              {tab === "unread"
                ? "You’re all caught up."
                : "No notifications yet. Activity on tasks will show up here."}
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  className={`w-full rounded-2xl border px-4 py-3 text-left transition-colors ${
                    row.read ? "opacity-85" : ""
                  }`}
                  style={{
                    borderColor: "color-mix(in srgb, var(--tg-hint) 15%, transparent)",
                    backgroundColor: row.read ? "transparent" : "var(--tg-secondary-bg)",
                  }}
                  onClick={() => void onOpenRow(row)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-2 text-sm font-semibold text-[var(--tg-text)]">
                      {row.title}
                    </p>
                    {!row.read && (
                      <span className="mt-1.5 size-2 shrink-0 rounded-full bg-[var(--tg-button)]" />
                    )}
                  </div>
                  <p className="mt-1 line-clamp-3 text-xs text-[var(--tg-hint)]">
                    {row.body}
                  </p>
                  <p className="mt-2 text-[10px] text-[var(--tg-hint)]">
                    {relativeTime(row.createdAt)}
                    {row.taskId ? " · Tap to open task" : ""}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
