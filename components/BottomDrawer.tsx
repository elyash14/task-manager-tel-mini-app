"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

interface BottomDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  titleId?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Bottom sheet portaled to document.body so `position: fixed` is not trapped
 * by sticky headers, backdrop-filter, or overflow ancestors (common in Mini Apps).
 */
export function BottomDrawer({
  open,
  onClose,
  title,
  titleId = "bottom-drawer-title",
  children,
  footer,
}: BottomDrawerProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!mounted) return null;

  return createPortal(
    <>
      <div
        className={`fixed inset-0 z-[200] bg-black/40 backdrop-blur-sm transition-opacity duration-300 ${
          open ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={onClose}
        aria-hidden={!open}
      />

      <div
        className={`fixed inset-x-0 bottom-0 z-[210] flex flex-col rounded-t-3xl bg-[var(--tg-bg)] shadow-2xl transition-transform duration-300 ease-out ${
          open ? "translate-y-0" : "translate-y-full pointer-events-none"
        }`}
        style={{ maxHeight: "min(92vh, 100dvh)" }}
        role="dialog"
        aria-modal={open}
        aria-labelledby={titleId}
      >
        <div className="flex shrink-0 justify-center pt-3 pb-1">
          <div className="h-1 w-10 rounded-full bg-[var(--tg-hint)]/40" />
        </div>

        <div className="flex shrink-0 items-center justify-between px-5 py-3">
          <h2
            id={titleId}
            className="text-base font-semibold text-[var(--tg-text)]"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[var(--tg-hint)] transition-colors hover:bg-[var(--tg-secondary-bg)]"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-2">
          {children}
        </div>

        {footer != null && (
          <div className="shrink-0 border-t border-[var(--tg-hint)]/20 px-5 py-4">
            {footer}
          </div>
        )}
      </div>
    </>,
    document.body
  );
}
