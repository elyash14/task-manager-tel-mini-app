"use client";

import { useEffect, useRef, useState } from "react";
import { Send, Trash2, Loader2 } from "lucide-react";
import { useUser } from "@/providers/TelegramProvider";
import { UserAvatar } from "./UserAvatar";
import { MentionText } from "./MentionText";
import { MentionTextarea, type MentionMember } from "./MentionTextarea";

interface Comment {
  id: string;
  content: string;
  createdAt: string;
  author: {
    id: number;
    firstName: string;
    lastName?: string;
    username?: string;
    photoUrl?: string | null;
  };
}

interface CommentThreadProps {
  taskId: string;
  initData: string;
  members: MentionMember[];
}

export function CommentThread({ taskId, initData, members }: CommentThreadProps) {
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
      <div className="flex max-h-64 flex-col gap-2 overflow-y-auto pr-1">
        {comments.map((c) => {
          const isMine = user?.id === c.author.id;
          return (
            <div key={c.id} className={`flex gap-2 ${isMine ? "flex-row-reverse" : ""}`}>
              <UserAvatar user={c.author} size={28} initData={initData} className="shrink-0" />
              <div
                className={`group flex max-w-[75%] min-w-0 flex-col gap-0.5 ${isMine ? "items-end" : "items-start"}`}
              >
                <div
                  className={`rounded-2xl px-3 py-2 text-sm ${
                    isMine
                      ? "bg-[var(--tg-button)] text-[var(--tg-button-text)]"
                      : "bg-[var(--tg-secondary-bg)] text-[var(--tg-text)]"
                  }`}
                >
                  <MentionText text={c.content} />
                </div>
                <div
                  className={`flex items-center gap-1.5 ${isMine ? "flex-row-reverse" : ""}`}
                >
                  <span className="text-[10px] text-[var(--tg-hint)]">
                    {new Date(c.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  {isMine && (
                    <button
                      type="button"
                      onClick={() => handleDelete(c.id)}
                      aria-label="Delete comment"
                      className="rounded-md p-1 text-[var(--tg-destructive)] hover:bg-[var(--tg-destructive)]/10"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2 pt-1">
        <MentionTextarea
          value={text}
          onChange={setText}
          members={members}
          placeholder="Add a comment…"
          multiline={false}
          className="flex-1"
        />
        <button
          type="submit"
          disabled={submitting || !text.trim()}
          className="flex items-center justify-center gap-2 self-end rounded-xl px-4 py-2 text-sm font-medium transition-opacity disabled:opacity-40"
          style={{ backgroundColor: "var(--tg-button)", color: "var(--tg-button-text)" }}
        >
          {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          Send
        </button>
      </form>
    </div>
  );
}
