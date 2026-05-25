"use client";

import type { ReactNode } from "react";
import {
  ArrowRight,
  ChevronDown,
  Clock,
  MessageSquare,
  Paperclip,
} from "lucide-react";
import { UserAvatar } from "./UserAvatar";
import { MentionText } from "./MentionText";

interface Task {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  labels: string[];
  dueDate?: string;
  assignee?: {
    id: number;
    firstName: string;
    lastName?: string;
    username?: string;
    photoUrl?: string | null;
  } | null;
  _count?: { comments: number; attachments: number };
}

const PRIORITY_ACCENT: Record<string, string> = {
  HIGH: "var(--tg-destructive)",
  MEDIUM: "#f59e0b",
  LOW: "#22c55e",
};

function statusColumnLabel(s: string) {
  switch (s) {
    case "TODO":
      return "To Do";
    case "IN_PROGRESS":
      return "In Progress";
    case "DONE":
      return "Done";
    default:
      return s.replace("_", " ");
  }
}

const STATUSES = ["TODO", "IN_PROGRESS", "DONE"] as const;

interface TaskCardProps {
  task: Task;
  onClick: () => void;
  initData?: string;
  /** Show only on draggable cards; keeps tap-to-open on the card body */
  dragHandle?: ReactNode;
  onStatusChange?: (status: string) => void;
}

export function TaskCard({
  task,
  onClick,
  initData = "",
  dragHandle,
  onStatusChange,
}: TaskCardProps) {
  const isOverdue =
    task.dueDate && task.status !== "DONE" && new Date(task.dueDate) < new Date();

  const accent = PRIORITY_ACCENT[task.priority] ?? "var(--tg-hint)";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      className="relative flex overflow-hidden rounded-2xl border border-[var(--tg-hint)]/12 bg-[var(--tg-bg)] text-left shadow-sm transition-[transform,box-shadow] active:scale-[0.992]"
      style={{
        boxShadow:
          "0 1px 2px color-mix(in srgb, var(--tg-hint) 10%, transparent), 0 4px 20px color-mix(in srgb, var(--tg-bg) 8%, transparent)",
      }}
    >
      {dragHandle ? (
        <div className="flex shrink-0 items-stretch justify-center py-2 pl-2">
          {dragHandle}
        </div>
      ) : null}
      <span
        className="w-1 shrink-0 rounded-l-xl"
        style={{ backgroundColor: accent }}
        aria-hidden
      />

      <div className="min-w-0 flex-1 p-3 sm:p-3.5">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                style={{
                  backgroundColor: "color-mix(in srgb, var(--tg-secondary-bg) 90%, transparent)",
                  color: "var(--tg-text)",
                  border: `1px solid ${accent}66`,
                }}
              >
                {task.priority}
              </span>
              {task.labels.map((label) => (
                <span
                  key={label}
                  className="rounded-full bg-[var(--tg-secondary-bg)] px-2 py-0.5 text-[10px] text-[var(--tg-hint)]"
                >
                  {label}
                </span>
              ))}
            </div>

            <h3 className="mb-1 line-clamp-2 text-[15px] font-semibold leading-snug tracking-tight text-[var(--tg-text)]">
              <MentionText text={task.title} />
            </h3>

            {task.description ? (
              <p className="mb-3 line-clamp-2 text-xs leading-relaxed text-[var(--tg-hint)]">
                <MentionText text={task.description} />
              </p>
            ) : null}
          </div>

          <div
            className="shrink-0"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <label className="sr-only" htmlFor={`status-${task.id}`}>
              Column
            </label>
            <div className="relative">
              <select
                id={`status-${task.id}`}
                value={task.status}
                onChange={(e) => onStatusChange?.(e.target.value)}
                disabled={!onStatusChange}
                className="w-[min(136px,calc(100vw-124px))] appearance-none rounded-xl border border-[var(--tg-hint)]/25 bg-[var(--tg-secondary-bg)] py-1.5 pl-2 pr-7 text-[11px] font-medium uppercase text-[var(--tg-text)] outline-none disabled:opacity-55"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {statusColumnLabel(s)}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-1 top-1/2 size-4 -translate-y-1/2 opacity-55"
                aria-hidden
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--tg-hint)]/10 pt-2.5 text-[11px] text-[var(--tg-hint)]">
          <div className="flex flex-wrap items-center gap-3">
            {task._count && task._count.comments > 0 && (
              <span className="flex items-center gap-0.5">
                <MessageSquare size={12} />
                {task._count.comments}
              </span>
            )}
            {task._count && task._count.attachments > 0 && (
              <span className="flex items-center gap-0.5">
                <Paperclip size={12} />
                {task._count.attachments}
              </span>
            )}
            {task.dueDate && (
              <span
                className={`flex items-center gap-0.5 ${isOverdue ? "font-semibold text-[var(--tg-destructive)]" : ""}`}
              >
                <Clock size={12} />
                {new Date(task.dueDate).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden items-center gap-0.5 text-[10px] font-medium text-[var(--tg-accent)] sm:flex">
              Open <ArrowRight size={11} />
            </span>
            {task.assignee && (
              <UserAvatar user={task.assignee} size={22} initData={initData} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
