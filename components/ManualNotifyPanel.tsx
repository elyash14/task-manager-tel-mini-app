"use client";

import { useState } from "react";
import { Send } from "lucide-react";

interface ManualNotifyPanelProps {
  initData: string;
}

export function ManualNotifyPanel({ initData }: ManualNotifyPanelProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  async function send() {
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-telegram-init-data": initData,
        },
        body: JSON.stringify({ message: text }),
      });
      if (res.ok) {
        setText("");
        setOpen(false);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium"
        style={{
          backgroundColor: "var(--tg-secondary-bg)",
          color: "var(--tg-text)",
        }}
      >
        <Send size={14} /> Notify group
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(calc(100vw-32px),320px)] rounded-2xl border border-[var(--tg-hint)]/20 bg-[var(--tg-bg)] p-4 shadow-xl">
          <p className="mb-2 text-xs text-[var(--tg-hint)]">
            Messages are sent with MarkdownV2; escape _ * [ ] ( ) ~ and other special characters.
          </p>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Your message..."
            rows={4}
            className="mb-3 w-full resize-none rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2 text-sm text-[var(--tg-text)] outline-none"
          />
          <button
            type="button"
            disabled={sending || !text.trim()}
            onClick={() => void send()}
            className="w-full rounded-xl py-2 text-sm font-medium opacity-90 disabled:opacity-50"
            style={{ backgroundColor: "var(--tg-button)", color: "var(--tg-button-text)" }}
          >
            {sending ? "Sending…" : "Send"}
          </button>
        </div>
      )}
    </div>
  );
}
