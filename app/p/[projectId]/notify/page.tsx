"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Loader2, Send } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { FeatureBanner } from "@/components/FeatureBanner";
import { MentionTextarea, type MentionMember } from "@/components/MentionTextarea";
import { useUser } from "@/providers/TelegramProvider";
import { useApi, useProject } from "@/providers/ProjectProvider";

interface AppCfg {
  features: {
    groupNotify: { enabled: boolean; message: string };
  };
}

export default function NotifyGroupPage() {
  const { initData, isReady } = useUser();
  const api = useApi();
  const { projectPath } = useProject();
  const [members, setMembers] = useState<MentionMember[]>([]);
  const [text, setText] = useState("");
  const [groupOk, setGroupOk] = useState(true);
  const [groupMsg, setGroupMsg] = useState("");
  const [sending, setSending] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!isReady) return;
    api("/api/members", { headers: { "x-telegram-init-data": initData } })
      .then((r) => r.json())
      .then((data) =>
        setMembers(Array.isArray(data) ? data : [])
      );

    api("/api/app-config", { headers: { "x-telegram-init-data": initData } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: AppCfg | null) => {
        const g = j?.features.groupNotify;
        if (g) {
          setGroupOk(g.enabled);
          setGroupMsg(g.message);
        }
      })
      .catch(() => {});
  }, [initData, isReady]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || sending || !groupOk) return;
    setSending(true);
    setBanner(null);
    try {
      const res = await api("/api/notifications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-telegram-init-data": initData,
        },
        body: JSON.stringify({ message: text.trim() }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        setBanner("Message sent to the group.");
        setText("");
      } else {
        setBanner(j.error ?? `Could not send (${res.status}).`);
      }
    } catch {
      setBanner("Network error.");
    } finally {
      setSending(false);
    }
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
      <header className="sticky top-0 z-30 border-b border-[var(--tg-hint)]/15 bg-[var(--tg-header-bg)] px-4 py-3">
        <div className="mx-auto flex max-w-xl flex-col gap-3">
          <div className="flex items-center gap-3">
            <Link
              href={projectPath()}
              className="flex items-center gap-1 rounded-xl px-2 py-2 text-sm text-[var(--tg-link)]"
            >
              <ArrowLeft size={18} /> Tasks
            </Link>
          </div>
          <AppHeader initData={initData} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-xl flex-1 overflow-auto px-4 py-6">
        <h1 className="mb-4 text-xl font-bold text-[var(--tg-text)]">
          Notify group
        </h1>

        {!groupOk && (
          <FeatureBanner variant="destructive" title="Group messaging unavailable">
            {groupMsg}
          </FeatureBanner>
        )}

        {banner && (
          <p className="mb-4 rounded-xl bg-[var(--tg-secondary-bg)] px-4 py-3 text-sm text-[var(--tg-text)]">
            {banner}
          </p>
        )}

        <p className="mb-4 text-xs text-[var(--tg-hint)]">
          Messages are sent to Telegram with MarkdownV2. Escape `_ * [ ] ( ) ~` and similar
          special characters when needed. Mention people with `@username` — they get a DM and an
          in-app notification.
        </p>

        <form onSubmit={handleSend} className="flex flex-col gap-4">
          <label className="text-xs font-medium text-[var(--tg-hint)]">Message</label>
          <MentionTextarea
            value={text}
            onChange={setText}
            members={members}
            placeholder="Your message… @username"
            rows={8}
          />
          <button
            type="submit"
            disabled={sending || !text.trim() || !groupOk}
            className="flex items-center justify-center gap-2 self-end rounded-xl px-6 py-3 text-sm font-medium disabled:opacity-40"
            style={{
              backgroundColor: "var(--tg-button)",
              color: "var(--tg-button-text)",
            }}
          >
            {sending ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Send size={16} />
            )}
            Send to group
          </button>
        </form>
      </main>
    </div>
  );
}
