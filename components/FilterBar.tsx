"use client";

import { useEffect, useState } from "react";
import { Filter } from "lucide-react";
import { BottomDrawer } from "@/components/BottomDrawer";
import { useApi } from "@/providers/ProjectProvider";

interface Member {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
}

export interface ActiveFilters {
  status?: string;
  assigneeId?: number;
  priority?: string;
  label?: string;
  dueAfter?: string;
  dueBefore?: string;
}

interface FilterBarProps {
  initData: string;
  activeFilters: ActiveFilters;
  onFilterChange: (filters: ActiveFilters) => void;
}

const STATUSES = ["TODO", "IN_PROGRESS", "DONE"];
const PRIORITIES = ["LOW", "MEDIUM", "HIGH"];

const STATUS_LABELS: Record<string, string> = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  DONE: "Done",
};

function countActiveFilters(f: ActiveFilters): number {
  let n = 0;
  if (f.status) n++;
  if (f.assigneeId != null) n++;
  if (f.priority) n++;
  if (f.label?.trim()) n++;
  if (f.dueAfter?.trim()) n++;
  if (f.dueBefore?.trim()) n++;
  return n;
}

export function FilterBar({
  initData,
  activeFilters,
  onFilterChange,
}: FilterBarProps) {
  const api = useApi();
  const [members, setMembers] = useState<Member[]>([]);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [assigneeId, setAssigneeId] = useState<number | undefined>();
  const [priority, setPriority] = useState("");
  const [label, setLabel] = useState("");
  const [dueAfter, setDueAfter] = useState("");
  const [dueBefore, setDueBefore] = useState("");

  const activeCount = countActiveFilters(activeFilters);

  useEffect(() => {
    api("/api/members")
      .then((r) => r.json())
      .then((data) => setMembers(Array.isArray(data) ? data : []))
      .catch(() => setMembers([]));
  }, [api, initData]);

  useEffect(() => {
    if (!open) return;
    setStatus(activeFilters.status ?? "");
    setAssigneeId(activeFilters.assigneeId);
    setPriority(activeFilters.priority ?? "");
    setLabel(activeFilters.label ?? "");
    setDueAfter(activeFilters.dueAfter ?? "");
    setDueBefore(activeFilters.dueBefore ?? "");
  }, [open, activeFilters]);

  function apply() {
    onFilterChange({
      status: status || undefined,
      assigneeId,
      priority: priority || undefined,
      label: label.trim() || undefined,
      dueAfter: dueAfter.trim() || undefined,
      dueBefore: dueBefore.trim() || undefined,
    });
    setOpen(false);
  }

  function reset() {
    setStatus("");
    setAssigneeId(undefined);
    setPriority("");
    setLabel("");
    setDueAfter("");
    setDueBefore("");
    onFilterChange({});
    setOpen(false);
  }

  const draftCount = countActiveFilters({
    status: status || undefined,
    assigneeId,
    priority: priority || undefined,
    label: label.trim() || undefined,
    dueAfter: dueAfter.trim() || undefined,
    dueBefore: dueBefore.trim() || undefined,
  });

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors"
        style={{
          backgroundColor:
            open || activeCount > 0
              ? "var(--tg-button)"
              : "var(--tg-secondary-bg)",
          color:
            open || activeCount > 0
              ? "var(--tg-button-text)"
              : "var(--tg-text)",
        }}
      >
        <Filter size={14} />
        Filters
        {activeCount > 0 && (
          <span className="ml-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-white/25 px-1 text-[10px] font-bold">
            {activeCount}
          </span>
        )}
      </button>

      <BottomDrawer
        open={open}
        onClose={() => setOpen(false)}
        title="Filters"
        titleId="filter-drawer-title"
        footer={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={reset}
              disabled={draftCount === 0 && activeCount === 0}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-[var(--tg-hint)] transition-colors hover:bg-[var(--tg-secondary-bg)] disabled:opacity-40"
            >
              Clear all
            </button>
            <button
              type="button"
              onClick={apply}
              className="ml-auto rounded-xl px-5 py-2.5 text-sm font-medium"
              style={{
                backgroundColor: "var(--tg-button)",
                color: "var(--tg-button-text)",
              }}
            >
              Apply filters
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4 pb-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--tg-hint)]">
              Status
            </label>
            <div className="flex flex-wrap gap-1.5">
              {STATUSES.map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => setStatus(status === s ? "" : s)}
                  className="rounded-full px-3 py-1.5 text-xs font-medium transition-colors"
                  style={{
                    backgroundColor:
                      status === s
                        ? "var(--tg-button)"
                        : "var(--tg-secondary-bg)",
                    color:
                      status === s
                        ? "var(--tg-button-text)"
                        : "var(--tg-text)",
                  }}
                >
                  {STATUS_LABELS[s] ?? s}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--tg-hint)]">
              Priority
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PRIORITIES.map((p) => (
                <button
                  type="button"
                  key={p}
                  onClick={() => setPriority(priority === p ? "" : p)}
                  className="rounded-full px-3 py-1.5 text-xs font-medium transition-colors"
                  style={{
                    backgroundColor:
                      priority === p
                        ? "var(--tg-button)"
                        : "var(--tg-secondary-bg)",
                    color:
                      priority === p
                        ? "var(--tg-button-text)"
                        : "var(--tg-text)",
                  }}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">
              Assignee
            </label>
            <select
              value={assigneeId ?? ""}
              onChange={(e) =>
                setAssigneeId(
                  e.target.value ? parseInt(e.target.value, 10) : undefined
                )
              }
              className="h-10 w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 text-sm text-[var(--tg-text)] outline-none focus:border-[var(--tg-button)]"
            >
              <option value="">All members</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.firstName} {m.lastName ?? ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">
              Label
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Exact label on task"
              className="w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2.5 text-sm text-[var(--tg-text)] outline-none focus:border-[var(--tg-button)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">
                Due from
              </label>
              <input
                type="date"
                value={dueAfter}
                onChange={(e) => setDueAfter(e.target.value)}
                className="w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2.5 text-sm text-[var(--tg-text)] outline-none focus:border-[var(--tg-button)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">
                Due until
              </label>
              <input
                type="date"
                value={dueBefore}
                onChange={(e) => setDueBefore(e.target.value)}
                className="w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2.5 text-sm text-[var(--tg-text)] outline-none focus:border-[var(--tg-button)]"
              />
            </div>
          </div>
        </div>
      </BottomDrawer>
    </>
  );
}
