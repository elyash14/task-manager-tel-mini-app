"use client";

import { useEffect, useRef, useState } from "react";
import { Send, Trash2, Loader2 } from "lucide-react";
import { useUser } from "@/providers/TelegramProvider";

interface Comment {
  id: string;
  content: string;
  createdAt: string;
  author: { id: number; firstName: string; lastName?: string; username?: string };
}

interface CommentThreadProps {
  taskId: string;
  initData: string;
}

export function CommentThread({ taskId, initData }: CommentThreadProps) {
  const { user } = useUser();
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const headers = { "x-telegram-init-data": initData, "Content-Type": "application/json" };

  async function fetchComments() {
    const res = await fetch(`/api/tasks/${taskId}/comments`, { headers });
    if (res.ok) setComments(await res.json());
    setLoading(false);
  }

  useEffect(() => {
    fetchComments();
  }, [taskId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [comments]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setSubmitting(true);
    const res = await fetch(`/api/tasks/${taskId}/comments`, {
      method: "POST",
      headers,
      body: JSON.stringify({ content: text }),
    });
    if (res.ok) {
      const comment = await res.json();
      setComments((prev) => [...prev, comment]);
      setText("");
    }
    setSubmitting(false);
  }

  async function handleDelete(commentId: string) {
    await fetch(`/api/tasks/${taskId}/comments?commentId=${commentId}`, {
      method: "DELETE",
      headers,
    });
    setComments((prev) => prev.filter((c) => c.id !== commentId));
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="animate-spin text-[var(--tg-hint)]" size={20} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {comments.length === 0 && (
        <p className="py-4 text-center text-sm text-[var(--tg-hint)]">No comments yet.</p>
      )}
      <div className="flex flex-col gap-2 max-h-64 overflow-y-auto pr-1">
        {comments.map((c) => {
          const isMine = user?.id === c.author.id;
          return (
            <div key={c.id} className={`flex gap-2 ${isMine ? "flex-row-reverse" : ""}`}>
              <div
                className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                style={{ backgroundColor: "var(--tg-button)" }}
              >
                {c.author.firstName[0]}
              </div>
              <div className={`group relative max-w-[75%] ${isMine ? "items-end" : "items-start"} flex flex-col`}>
                <div
                  className={`rounded-2xl px-3 py-2 text-sm ${
                    isMine
                      ? "bg-[var(--tg-button)] text-[var(--tg-button-text)]"
                      : "bg-[var(--tg-secondary-bg)] text-[var(--tg-text)]"
                  }`}
                >
                  {c.content}
                </div>
                <span className="mt-0.5 text-[10px] text-[var(--tg-hint)]">
                  {new Date(c.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
                {isMine && (
                  <button
                    onClick={() => handleDelete(c.id)}
                    className="absolute -top-1 -right-6 hidden group-hover:flex items-center justify-center text-[var(--tg-destructive)]"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2 pt-1">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a comment…"
          className="flex-1 rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2 text-sm text-[var(--tg-text)] placeholder:text-[var(--tg-hint)] outline-none focus:border-[var(--tg-button)] transition-colors"
        />
        <button
          type="submit"
          disabled={submitting || !text.trim()}
          className="flex items-center justify-center rounded-xl px-3 py-2 transition-opacity disabled:opacity-40"
          style={{ backgroundColor: "var(--tg-button)", color: "var(--tg-button-text)" }}
        >
          {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
        </button>
      </form>
    </div>
  );
}
