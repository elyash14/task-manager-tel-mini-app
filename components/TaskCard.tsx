"use client";

import { Clock, Paperclip, MessageSquare } from "lucide-react";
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

const PRIORITY_COLORS: Record<string, string> = {
  HIGH: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
  MEDIUM: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  LOW: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
};

const PRIORITY_ICONS: Record<string, string> = {
  HIGH: "🔴",
  MEDIUM: "🟡",
  LOW: "🟢",
};

interface TaskCardProps {
  task: Task;
  onClick: () => void;
  initData?: string;
}

export function TaskCard({ task, onClick, initData = "" }: TaskCardProps) {
  const isOverdue =
    task.dueDate && task.status !== "DONE" && new Date(task.dueDate) < new Date();

  return (
    <div
      onClick={onClick}
      className="group cursor-pointer rounded-2xl border border-[var(--tg-hint)]/20 bg-[var(--tg-bg)] p-4 shadow-sm transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98]"
      style={{ borderColor: "color-mix(in srgb, var(--tg-hint) 20%, transparent)" }}
    >
      {/* Priority + Labels row */}
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${PRIORITY_COLORS[task.priority]}`}
        >
          {PRIORITY_ICONS[task.priority]} {task.priority}
        </span>
        {task.labels.map((label) => (
          <span
            key={label}
            className="rounded-full bg-[var(--tg-secondary-bg)] px-2 py-0.5 text-xs text-[var(--tg-hint)]"
          >
            {label}
          </span>
        ))}
      </div>

      {/* Title */}
      <h3 className="mb-2 text-sm font-semibold leading-snug text-[var(--tg-text)] line-clamp-2">
        <MentionText text={task.title} />
      </h3>

      {/* Description */}
      {task.description && (
        <p className="mb-3 text-xs text-[var(--tg-hint)] line-clamp-2">
          <MentionText text={task.description} />
        </p>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[var(--tg-hint)]">
          {task._count && task._count.comments > 0 && (
            <span className="flex items-center gap-0.5">
              <MessageSquare size={11} />
              {task._count.comments}
            </span>
          )}
          {task._count && task._count.attachments > 0 && (
            <span className="flex items-center gap-0.5">
              <Paperclip size={11} />
              {task._count.attachments}
            </span>
          )}
          {task.dueDate && (
            <span
              className={`flex items-center gap-0.5 ${isOverdue ? "text-[var(--tg-destructive)] font-medium" : ""}`}
            >
              <Clock size={11} />
              {new Date(task.dueDate).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })}
            </span>
          )}
        </div>

        {task.assignee && (
          <span title={`${task.assignee.firstName} ${task.assignee.lastName ?? ""}`}>
            <UserAvatar user={task.assignee} size={24} initData={initData} />
          </span>
        )}
      </div>
    </div>
  );
}
