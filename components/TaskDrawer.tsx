"use client";

import { useEffect, useState } from "react";
import { X, Loader2, Calendar, Tag, User, Flag } from "lucide-react";
import { CommentThread } from "./CommentThread";
import { AttachmentPanel } from "./AttachmentPanel";
import { useUser } from "@/providers/TelegramProvider";

interface Member {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
}

interface Task {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  labels: string[];
  dueDate?: string;
  assigneeId?: number | null;
  assignee?: Member | null;
}

interface TaskDrawerProps {
  taskId: string | null;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  initData: string;
}

const STATUSES = ["TODO", "IN_PROGRESS", "DONE"];
const PRIORITIES = ["LOW", "MEDIUM", "HIGH"];

const STATUS_LABELS: Record<string, string> = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  DONE: "Done",
};

type Tab = "details" | "comments" | "attachments";

export function TaskDrawer({ taskId, open, onClose, onSaved, initData }: TaskDrawerProps) {
  const { user } = useUser();
  const [tab, setTab] = useState<Tab>("details");
  const [task, setTask] = useState<Task | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("TODO");
  const [priority, setPriority] = useState("MEDIUM");
  const [assigneeId, setAssigneeId] = useState<number | "">("");
  const [dueDate, setDueDate] = useState("");
  const [labelInput, setLabelInput] = useState("");
  const [labels, setLabels] = useState<string[]>([]);

  const headers = { "x-telegram-init-data": initData, "Content-Type": "application/json" };
  const isNew = !taskId;

  useEffect(() => {
    fetch("/api/members", { headers: { "x-telegram-init-data": initData } })
      .then((r) => r.json())
      .then((data) => setMembers(Array.isArray(data) ? data : []))
      .catch(() => setMembers([]));
  }, [initData]);

  useEffect(() => {
    if (!open) return;
    setTab("details");
    if (taskId) {
      setLoading(true);
      fetch(`/api/tasks/${taskId}`, { headers: { "x-telegram-init-data": initData } })
        .then((r) => r.json())
        .then((t: Task) => {
          setTask(t);
          setTitle(t.title);
          setDescription(t.description ?? "");
          setStatus(t.status);
          setPriority(t.priority);
          setAssigneeId(t.assigneeId ?? "");
          setDueDate(t.dueDate ? t.dueDate.slice(0, 10) : "");
          setLabels(t.labels ?? []);
        })
        .finally(() => setLoading(false));
    } else {
      setTask(null);
      setTitle("");
      setDescription("");
      setStatus("TODO");
      setPriority("MEDIUM");
      setAssigneeId("");
      setDueDate("");
      setLabels([]);
      setLabelInput("");
    }
  }, [taskId, open]);

  async function handleSave() {
    if (!title.trim()) return;
    setSaving(true);
    const body = {
      title,
      description,
      status,
      priority,
      labels,
      dueDate: dueDate || null,
      assigneeId: assigneeId !== "" ? Number(assigneeId) : null,
    };

    const url = isNew ? "/api/tasks" : `/api/tasks/${taskId}`;
    const method = isNew ? "POST" : "PATCH";

    const res = await fetch(url, { method, headers, body: JSON.stringify(body) });
    setSaving(false);
    if (res.ok) {
      onSaved();
      onClose();
    }
  }

  async function handleDelete() {
    if (!taskId || !confirm("Delete this task?")) return;
    await fetch(`/api/tasks/${taskId}`, { method: "DELETE", headers: { "x-telegram-init-data": initData } });
    onSaved();
    onClose();
  }

  function addLabel(e: React.KeyboardEvent) {
    if (e.key === "Enter" && labelInput.trim()) {
      e.preventDefault();
      if (!labels.includes(labelInput.trim())) setLabels((l) => [...l, labelInput.trim()]);
      setLabelInput("");
    }
  }

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0 pointer-events-none"}`}
        onClick={onClose}
      />

      {/* Drawer */}
      <div
        className={`fixed bottom-0 left-0 right-0 z-50 flex flex-col rounded-t-3xl bg-[var(--tg-bg)] shadow-2xl transition-transform duration-300 ease-out ${open ? "translate-y-0" : "translate-y-full"}`}
        style={{ maxHeight: "92vh" }}
      >
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="h-1 w-10 rounded-full bg-[var(--tg-hint)]/40" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3">
          <h2 className="text-base font-semibold text-[var(--tg-text)]">
            {isNew ? "New Task" : "Edit Task"}
          </h2>
          <button onClick={onClose} className="rounded-full p-1.5 text-[var(--tg-hint)] hover:bg-[var(--tg-secondary-bg)] transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Tabs (only for existing tasks) */}
        {!isNew && (
          <div className="flex gap-1 border-b border-[var(--tg-hint)]/20 px-5">
            {(["details", "comments", "attachments"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-3 py-2 text-sm font-medium capitalize transition-colors border-b-2 -mb-px ${
                  tab === t
                    ? "border-[var(--tg-button)] text-[var(--tg-button)]"
                    : "border-transparent text-[var(--tg-hint)]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="animate-spin text-[var(--tg-hint)]" size={24} />
            </div>
          ) : tab === "details" ? (
            <div className="flex flex-col gap-4">
              {/* Title */}
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">Title *</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Task title"
                  className="w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2.5 text-sm text-[var(--tg-text)] placeholder:text-[var(--tg-hint)] outline-none focus:border-[var(--tg-button)] transition-colors"
                />
              </div>

              {/* Description */}
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional description…"
                  rows={3}
                  className="w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2.5 text-sm text-[var(--tg-text)] placeholder:text-[var(--tg-hint)] outline-none focus:border-[var(--tg-button)] transition-colors resize-none"
                />
              </div>

              {/* Status + Priority */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2.5 text-sm text-[var(--tg-text)] outline-none"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2.5 text-sm text-[var(--tg-text)] outline-none"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Assignee */}
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">Assignee</label>
                <select
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value ? parseInt(e.target.value) : "")}
                  className="w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2.5 text-sm text-[var(--tg-text)] outline-none"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.firstName} {m.lastName ?? ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* Due Date */}
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">Due Date</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2.5 text-sm text-[var(--tg-text)] outline-none focus:border-[var(--tg-button)] transition-colors"
                />
              </div>

              {/* Labels */}
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--tg-hint)]">Labels</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {labels.map((l) => (
                    <span
                      key={l}
                      className="flex items-center gap-1 rounded-full bg-[var(--tg-secondary-bg)] px-2.5 py-1 text-xs text-[var(--tg-text)]"
                    >
                      {l}
                      <button
                        onClick={() => setLabels((prev) => prev.filter((x) => x !== l))}
                        className="text-[var(--tg-hint)] hover:text-[var(--tg-destructive)]"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <input
                  value={labelInput}
                  onChange={(e) => setLabelInput(e.target.value)}
                  onKeyDown={addLabel}
                  placeholder="Type label + Enter"
                  className="w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2 text-sm text-[var(--tg-text)] placeholder:text-[var(--tg-hint)] outline-none focus:border-[var(--tg-button)] transition-colors"
                />
              </div>
            </div>
          ) : tab === "comments" ? (
            <CommentThread taskId={taskId!} initData={initData} />
          ) : (
            <AttachmentPanel taskId={taskId!} initData={initData} />
          )}
        </div>

        {/* Footer actions */}
        <div className="flex items-center gap-2 border-t border-[var(--tg-hint)]/20 px-5 py-4">
          {!isNew && tab === "details" && (
            <button
              onClick={handleDelete}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-[var(--tg-destructive)] hover:bg-[var(--tg-destructive)]/10 transition-colors"
            >
              Delete
            </button>
          )}
          {tab === "details" && (
            <button
              onClick={handleSave}
              disabled={saving || !title.trim()}
              className="ml-auto flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium disabled:opacity-40 transition-opacity"
              style={{ backgroundColor: "var(--tg-button)", color: "var(--tg-button-text)" }}
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              {isNew ? "Create Task" : "Save Changes"}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
