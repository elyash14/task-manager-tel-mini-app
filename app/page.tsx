"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { KanbanBoard, type BoardTask } from "@/components/KanbanBoard";
import { FilterBar, type ActiveFilters } from "@/components/FilterBar";
import { TaskDrawer } from "@/components/TaskDrawer";
import { ManualNotifyPanel } from "@/components/ManualNotifyPanel";
import { UserAvatar } from "@/components/UserAvatar";
import { useUser } from "@/providers/TelegramProvider";

export default function Home() {
  const { initData, isReady, user } = useUser();
  const [tasks, setTasks] = useState<BoardTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<ActiveFilters>({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTaskId, setDrawerTaskId] = useState<string | null>(null);

  const fetchTasks = useCallback(async () => {
    if (!isReady) return;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (filters.status) params.set("status", filters.status);
    if (filters.assigneeId != null) params.set("assigneeId", String(filters.assigneeId));
    if (filters.priority) params.set("priority", filters.priority);
    if (filters.label) params.set("label", filters.label);
    if (filters.dueAfter) params.set("dueAfter", filters.dueAfter);
    if (filters.dueBefore) params.set("dueBefore", filters.dueBefore);

    const qs = params.toString();
    const url = qs ? `/api/tasks?${qs}` : "/api/tasks";

    try {
      const res = await fetch(url, {
        headers: { "x-telegram-init-data": initData },
      });
      if (res.status === 401) {
        setError(
          "Unauthorized. Open inside Telegram or set DEV_BYPASS_AUTH=true for local dev."
        );
        setTasks([]);
        return;
      }
      if (!res.ok) {
        setError("Could not load tasks.");
        setTasks([]);
        return;
      }
      const data = (await res.json()) as BoardTask[];
      setTasks(Array.isArray(data) ? data : []);
    } catch {
      setError("Network error.");
      setTasks([]);
    } finally {
      setLoading(false);
    }
  }, [filters, initData, isReady]);

  useEffect(() => {
    void fetchTasks();
  }, [fetchTasks]);

  function openCreate() {
    setDrawerTaskId(null);
    setDrawerOpen(true);
  }

  function openTask(id: string) {
    setDrawerTaskId(id);
    setDrawerOpen(true);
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
      <header className="sticky top-0 z-40 border-b border-[var(--tg-hint)]/15 bg-[var(--tg-header-bg)]/95 px-4 py-3 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {user && (
              <UserAvatar
                user={{
                  id: user.id,
                  firstName: user.first_name,
                  lastName: user.last_name,
                  photoUrl: user.photo_url,
                }}
                size={36}
                initData={initData}
              />
            )}
            <div>
              <h1 className="text-lg font-bold text-[var(--tg-text)]">Tasks</h1>
              {user && (
                <p className="text-xs text-[var(--tg-hint)]">
                  {user.first_name}
                  {user.last_name ? ` ${user.last_name}` : ""}
                  {user.username ? ` @${user.username}` : ""}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <FilterBar initData={initData} onFilterChange={setFilters} />
            <ManualNotifyPanel initData={initData} />
            <Link
              href="/members"
              className="rounded-xl px-3 py-2 text-sm font-medium"
              style={{
                backgroundColor: "var(--tg-secondary-bg)",
                color: "var(--tg-text)",
              }}
            >
              Members
            </Link>
            <button
              type="button"
              onClick={openCreate}
              className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium"
              style={{
                backgroundColor: "var(--tg-button)",
                color: "var(--tg-button-text)",
              }}
            >
              <Plus size={16} strokeWidth={2.5} />
              New
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 overflow-auto px-4 py-4">
        {error && (
          <div
            className="mb-4 rounded-2xl border border-[var(--tg-destructive)]/40 bg-[var(--tg-destructive)]/10 px-4 py-3 text-sm text-[var(--tg-text)]"
            role="alert"
          >
            {error}
          </div>
        )}
        {loading ? (
          <p className="text-center text-sm text-[var(--tg-hint)]">Loading tasks…</p>
        ) : (
          <KanbanBoard
            tasks={tasks}
            initData={initData}
            onTaskClick={openTask}
            onRefresh={() => void fetchTasks()}
          />
        )}
      </main>

      <button
        type="button"
        aria-label="Create task"
        onClick={openCreate}
        className="fixed bottom-6 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full shadow-lg md:hidden"
        style={{
          backgroundColor: "var(--tg-button)",
          color: "var(--tg-button-text)",
        }}
      >
        <Plus size={26} strokeWidth={2.5} />
      </button>

      <TaskDrawer
        taskId={drawerTaskId}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onSaved={() => void fetchTasks()}
        initData={initData}
      />
    </div>
  );
}
