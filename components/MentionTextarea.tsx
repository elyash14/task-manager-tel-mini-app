"use client";

import { useMemo, useRef, useState } from "react";

export interface MentionMember {
  id: number;
  firstName: string;
  lastName?: string | null;
  username?: string | null;
}

interface MentionTextareaProps {
  value: string;
  onChange: (value: string) => void;
  members: MentionMember[];
  placeholder?: string;
  rows?: number;
  multiline?: boolean;
  className?: string;
}

export function MentionTextarea({
  value,
  onChange,
  members,
  placeholder,
  rows = 3,
  multiline = true,
  className = "",
}: MentionTextareaProps) {
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  const mentionable = useMemo(
    () => members.filter((m) => m.username?.trim()),
    [members]
  );

  const suggestions = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return mentionable
      .filter((m) => {
        const u = m.username!.toLowerCase();
        const name = `${m.firstName} ${m.lastName ?? ""}`.toLowerCase();
        return u.includes(q) || name.includes(q);
      })
      .slice(0, 8);
  }, [mentionQuery, mentionable]);

  function updateMentionState(next: string, cursor: number) {
    const before = next.slice(0, cursor);
    const at = before.lastIndexOf("@");
    if (at === -1) {
      setMentionQuery(null);
      return;
    }
    const fragment = before.slice(at + 1);
    if (/\s/.test(fragment)) {
      setMentionQuery(null);
      return;
    }
    setMentionQuery(fragment);
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const next = e.target.value;
    onChange(next);
    updateMentionState(next, e.target.selectionStart ?? next.length);
  }

  function insertMention(username: string) {
    const el = inputRef.current;
    const cursor = el?.selectionStart ?? value.length;
    const before = value.slice(0, cursor);
    const after = value.slice(cursor);
    const at = before.lastIndexOf("@");
    if (at === -1) return;

    const next = `${before.slice(0, at)}@${username} ${after}`;
    onChange(next);
    setMentionQuery(null);
    requestAnimationFrame(() => {
      const pos = at + username.length + 2;
      el?.setSelectionRange(pos, pos);
      el?.focus();
    });
  }

  const inputClass =
    "w-full rounded-xl border border-[var(--tg-hint)]/30 bg-[var(--tg-secondary-bg)] px-3 py-2.5 text-sm text-[var(--tg-text)] placeholder:text-[var(--tg-hint)] outline-none focus:border-[var(--tg-button)] transition-colors";

  return (
    <div className="relative">
      {multiline ? (
        <textarea
          ref={inputRef as React.RefObject<HTMLTextAreaElement>}
          value={value}
          onChange={handleChange}
          onClick={(e) =>
            updateMentionState(value, (e.target as HTMLTextAreaElement).selectionStart ?? 0)
          }
          onKeyUp={(e) =>
            updateMentionState(value, (e.target as HTMLTextAreaElement).selectionStart ?? 0)
          }
          placeholder={placeholder}
          rows={rows}
          className={`${inputClass} resize-none ${className}`}
        />
      ) : (
        <input
          ref={inputRef as React.RefObject<HTMLInputElement>}
          value={value}
          onChange={handleChange}
          onClick={(e) =>
            updateMentionState(value, (e.target as HTMLInputElement).selectionStart ?? 0)
          }
          onKeyUp={(e) =>
            updateMentionState(value, (e.target as HTMLInputElement).selectionStart ?? 0)
          }
          placeholder={placeholder}
          className={`${inputClass} ${className}`}
        />
      )}
      <p className="mt-1 text-[10px] text-[var(--tg-hint)]">
        Type @username to mention someone (they get a Telegram DM). Members need a public @username
        in the app database.
      </p>
      {suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 top-full z-50 mt-1 max-h-40 overflow-y-auto rounded-xl border border-[var(--tg-hint)]/20 bg-[var(--tg-bg)] py-1 shadow-lg">
          {suggestions.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertMention(m.username!);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-[var(--tg-text)] hover:bg-[var(--tg-secondary-bg)]"
              >
                <span className="font-medium">@{m.username}</span>
                <span className="truncate text-xs text-[var(--tg-hint)]">
                  {m.firstName} {m.lastName ?? ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
