"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { KanbanBoard, type BoardTask } from "@/components/KanbanBoard";
import { FilterBar, type ActiveFilters } from "@/components/FilterBar";
import { TaskDrawer } from "@/components/TaskDrawer";
import { AppHeader, CreateTaskFAB } from "@/components/AppHeader";
import { UserAvatar } from "@/components/UserAvatar";
import { ProjectSwitcher } from "@/components/ProjectSwitcher";
import { useUser } from "@/providers/TelegramProvider";
import { useApi, useProject } from "@/providers/ProjectProvider";

function TasksHomeInner() {
  const { initData, isReady, user } = useUser();
  const router = useRouter();
  const api = useApi();
  const { projectPath } = useProject();
  const searchParams = useSearchParams();
  const [tasks, setTasks] = useState<BoardTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<ActiveFilters>({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTaskId, setDrawerTaskId] = useState<string | null>(null);

  const taskFromUrl = searchParams.get("task");

  useEffect(() => {
    if (!taskFromUrl || !isReady) return;
    setDrawerTaskId(taskFromUrl);
    setDrawerOpen(true);
    router.replace(projectPath(), { scroll: false });
  }, [taskFromUrl, isReady, router, projectPath]);

  const fetchTasks = useCallback(async (options?: { silent?: boolean }) => {
    if (!isReady) return;
    const silent = options?.silent === true;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    const params = new URLSearchParams();
    if (filters.status) params.set("status", filters.status);
    if (filters.assigneeId != null)
      params.set("assigneeId", String(filters.assigneeId));
    if (filters.priority) params.set("priority", filters.priority);
    if (filters.label) params.set("label", filters.label);
    if (filters.dueAfter) params.set("dueAfter", filters.dueAfter);
    if (filters.dueBefore) params.set("dueBefore", filters.dueBefore);

    const qs = params.toString();
    const url = qs ? `/api/tasks?${qs}` : "/api/tasks";

    try {
      const res = await api(url);
      if (res.status === 401) {
        setError(
          "Unauthorized. Open inside Telegram or set DEV_BYPASS_AUTH=true for local dev."
        );
        if (!silent) setTasks([]);
        return;
      }
      if (!res.ok) {
        if (!silent) {
          setError("Could not load tasks.");
          setTasks([]);
        }
        return;
      }
      const data = (await res.json()) as BoardTask[];
      setTasks(Array.isArray(data) ? data : []);
    } catch {
      if (!silent) {
        setError("Network error.");
        setTasks([]);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [api, filters, isReady]);

  useEffect(() => {
    void fetchTasks();
  }, [fetchTasks]);

  const reorderDisabled = useMemo(() => {
    const f = filters;
    return Boolean(
      f.status ||
        f.assigneeId != null ||
        f.priority ||
        f.label ||
        f.dueAfter ||
        f.dueBefore
    );
  }, [filters]);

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
      <header className="sticky top-0 z-30 shrink-0 border-b border-[var(--tg-hint)]/15 bg-[var(--tg-header-bg)] px-4 py-3">
        <div className="mx-auto flex max-w-xl flex-col gap-3 lg:max-w-6xl">
          <div className="flex flex-wrap items-start justify-between gap-3">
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
              <div className="min-w-0">
                <ProjectSwitcher />
                {user && (
                  <p className="text-xs text-[var(--tg-hint)]">
                    {user.first_name}
                    {user.last_name ? ` ${user.last_name}` : ""}
                    {user.username ? ` @${user.username}` : ""}
                  </p>
                )}
              </div>
            </div>
          </div>
          <AppHeader
            initData={initData}
            toolbar={
              <FilterBar
                initData={initData}
                activeFilters={filters}
                onFilterChange={setFilters}
              />
            }
          />
        </div>
      </header>

      <main className="mx-auto w-full max-w-xl flex-1 overflow-auto px-4 py-4 lg:max-w-6xl">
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
            onRefresh={() => void fetchTasks({ silent: true })}
            reorderDisabled={reorderDisabled}
          />
        )}
      </main>

      <CreateTaskFAB onClick={openCreate} />

      <TaskDrawer
        taskId={drawerTaskId}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onSaved={() => void fetchTasks({ silent: true })}
        initData={initData}
      />
    </div>
  );
}

export default function ProjectBoardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center p-8 text-sm text-[var(--tg-hint)]">
          Loading…
        </div>
      }
    >
      <TasksHomeInner />
    </Suspense>
  );
}
