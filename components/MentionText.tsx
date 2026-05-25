"use client";

const MENTION_PART = /(@[a-zA-Z][a-zA-Z0-9_]{4,31})/g;

export function MentionText({ text, className = "" }: { text: string; className?: string }) {
  const parts = text.split(MENTION_PART);

  return (
    <span className={className}>
      {parts.map((part, i) =>
        part.startsWith("@") ? (
          <span key={i} className="font-medium text-[var(--tg-link)]">
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </span>
  );
}
