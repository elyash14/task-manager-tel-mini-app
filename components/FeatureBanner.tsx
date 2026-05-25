"use client";

interface FeatureBannerProps {
  variant?: "warning" | "destructive" | "info";
  title?: string;
  children: React.ReactNode;
  className?: string;
}

export function FeatureBanner({
  variant = "warning",
  title,
  children,
  className = "",
}: FeatureBannerProps) {
  const base =
    "rounded-xl border px-4 py-3 text-sm leading-snug text-[var(--tg-text)]";

  const styles =
    variant === "destructive"
      ? "border-[var(--tg-destructive)]/45 bg-[var(--tg-destructive)]/10"
      : variant === "info"
        ? "border-[var(--tg-hint)]/25 bg-[var(--tg-secondary-bg)]"
        : "border-[var(--tg-accent)]/30 bg-[var(--tg-accent)]/8";

  return (
    <div className={`${base} ${styles} ${className}`} role="status">
      {title ? <p className="mb-1 font-semibold">{title}</p> : null}
      <div className="opacity-95">{children}</div>
    </div>
  );
}
