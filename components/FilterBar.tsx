"use client";

import { useEffect, useState } from "react";
import { Filter, X } from "lucide-react";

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
  onFilterChange: (filters: ActiveFilters) => void;
}

const STATUSES = ["TODO", "IN_PROGRESS", "DONE"];
const PRIORITIES = ["LOW", "MEDIUM", "HIGH"];

export function FilterBar({ initData, onFilterChange }: FilterBarProps) {
  const [members, setMembers] = useState<Member[]>([]);
  const [status, setStatus] = useState("");
  const [assigneeId, setAssigneeId] = useState<number | undefined>();
  const [priority, setPriority] = useState("");
  const [label, setLabel] = useState("");
  const [dueAfter, setDueAfter] = useState("");
  const [dueBefore, setDueBefore] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    fetch("/api/members", { headers: { "x-telegram-init-data": initData } })
      .then((r) => r.json())
      .then((data) => setMembers(Array.isArray(data) ? data : []))
      .catch(() => setMembers([]));
  }, [initData]);

  function apply() {
    onFilterChange({
      status: status || undefined,
      assigneeId,
      priority: priority || undefined,
      label: label.trim() || undefined,
      dueAfter: dueAfter.trim() || undefined,
      dueBefore: dueBefore.trim() || undefined,
    });
  }

  function reset() {
    setStatus("");
    setAssigneeId(undefined);
    setPriority("");
    setLabel("");
    setDueAfter("");
    setDueBefore("");
    onFilterChange({});
  }

  const hasFilters =
    !!status ||
    assigneeId != null ||
    !!priority ||
    !!label.trim() ||
    !!dueAfter.trim() ||
    !!dueBefore.trim();

  return (
    <div className="relative">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors"
          style={{
            backgroundColor: open ? "var(--tg-button)" : "var(--tg-secondary-bg)",
            color: open ? "var(--tg-button-text)" : "var(--tg-text)",
          }}
        >
          <Filter size={14} />
          Filters
          {hasFilters && (
            <span className="ml-1 flex h-4 w-4 items-center justify-center rounded-full bg-white/30 text-[10px] font-bold">
              !
            </span>
          )}
        </button>
        {hasFilters && (
          <button
            type="button"
            onClick={reset}
            className="flex items-center gap-1 rounded-xl px-2 py-2 text-xs text-[var(--tg-hint)] hover:text-[var(--tg-destructive)] transition-colors"
          >
            <X size={12} /> Clear
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-2 w-72 rounded-2xl border border-[var(--tg-hint)]/20 bg-[var(--tg-bg)] p-4 shadow-xl">
          <div className="flex max-h-[min(70vh,480px)] flex-col gap-3 overflow-y-auto">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">Status</label>
              <div className="flex flex-wrap gap-1.5">
                {STATUSES.map((s) => (
                  <button
                    type="button"
                    key={s}
                    onClick={() => setStatus(status === s ? "" : s)}
                    className="rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
                    style={{
                      backgroundColor: status === s ? "var(--tg-button)" : "var(--tg-secondary-bg)",
                      color: status === s ? "var(--tg-button-text)" : "var(--tg-text)",
                    }}
                  >
                    {s.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">Priority</label>
              <div className="flex flex-wrap gap-1.5">
                {PRIORITIES.map((p) => (
                  <button
                    type="button"
                    key={p}
                    onClick={() => setPriority(priority === p ? "" : p)}
                    className="rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
                    style={{
                      backgroundColor: priority === p ? "var(--tg-button)" : "var(--tg-secondary-bg)",
                      color: priority === p ? "var(--tg-button-text)" : "var(--tg-text)",
                    }}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">Assignee</label>
              <select
                value={assigneeId ?? ""}
                onChange={(e) =>
                  setAssigneeId(e.target.value ? parseInt(e.target.value, 10) : undefined)
                }
                className="w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2 text-sm text-[var(--tg-text)] outline-none"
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
              <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">Label</label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Exact label on task"
                className="w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2 text-sm text-[var(--tg-text)] outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">
                  Due from
                </label>
                <input
                  type="date"
                  value={dueAfter}
                  onChange={(e) => setDueAfter(e.target.value)}
                  className="w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2 text-sm text-[var(--tg-text)] outline-none"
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
                  className="w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2 text-sm text-[var(--tg-text)] outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                apply();
                setOpen(false);
              }}
              className="w-full rounded-xl py-2 text-sm font-medium transition-opacity"
              style={{ backgroundColor: "var(--tg-button)", color: "var(--tg-button-text)" }}
            >
              Apply Filters
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
