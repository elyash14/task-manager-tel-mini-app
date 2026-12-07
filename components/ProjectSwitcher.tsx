"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, FolderKanban, Plus } from "lucide-react";
import { BottomDrawer } from "@/components/BottomDrawer";
import { useApi, useProject, type ProjectInfo } from "@/providers/ProjectProvider";

/** Project name in the board header; tap to switch to another project. */
export function ProjectSwitcher() {
  const api = useApi();
  const router = useRouter();
  const { project, projectId } = useProject();
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState<ProjectInfo[] | null>(null);

  useEffect(() => {
    if (!open) return;
    api("/api/projects")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { projects?: ProjectInfo[] } | null) => setProjects(data?.projects ?? []))
      .catch(() => setProjects([]));
  }, [api, open]);

  function choose(id: string) {
    setOpen(false);
    if (id !== projectId) router.push(`/p/${encodeURIComponent(id)}`);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-w-0 items-center gap-1 text-left"
        aria-haspopup="dialog"
      >
        <h1 className="truncate text-lg font-bold text-[var(--tg-text)]">
          {project?.name ?? "Tasks"}
        </h1>
        <ChevronDown size={18} className="shrink-0 text-[var(--tg-hint)]" />
      </button>

      <BottomDrawer
        open={open}
        onClose={() => setOpen(false)}
        title="Projects"
        titleId="project-switcher-title"
        footer={
          <Link
            href="/?pick=1"
            onClick={() => setOpen(false)}
            className="flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-[var(--tg-link)]"
          >
            <Plus size={16} /> New project
          </Link>
        }
      >
        {projects === null ? (
          <p className="py-6 text-center text-sm text-[var(--tg-hint)]">Loading…</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {projects.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => choose(p.id)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[var(--tg-hint)]/15 bg-[var(--tg-secondary-bg)] px-4 py-3 text-left"
                >
                  <FolderKanban size={18} className="shrink-0 text-[var(--tg-hint)]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-[var(--tg-text)]">
                      {p.name}
                    </span>
                    <span className="block text-xs text-[var(--tg-hint)]">
                      {p.telegramLinked ? "Telegram group" : "Personal"} ·{" "}
                      {p.role.toLowerCase()}
                    </span>
                  </span>
                  {p.id === projectId && (
                    <Check size={18} className="shrink-0 text-[var(--tg-button)]" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </BottomDrawer>
    </>
  );
}
