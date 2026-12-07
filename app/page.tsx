"use client";

import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FolderKanban, Plus } from "lucide-react";
import { useUser } from "@/providers/TelegramProvider";
import { readLastProject, type ProjectInfo } from "@/providers/ProjectProvider";

/** Telegram `startapp` values may only contain A–Z, a–z, 0–9, _ and -. */
const START_PARAM_RE = /^[A-Za-z0-9_-]{1,64}$/;

function projectHref(id: string) {
  return `/p/${encodeURIComponent(id)}`;
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 items-center justify-center p-8 text-sm text-[var(--tg-hint)]">
      {children}
    </div>
  );
}

/**
 * Entry point: opens the project from the Telegram deep link, else the last
 * used project, else the only project; otherwise lets the user pick or create one.
 * `?pick=1` always shows the picker.
 */
function ProjectPicker() {
  const { initData, isReady, startParam } = useUser();
  const router = useRouter();
  const searchParams = useSearchParams();
  const forcePicker = searchParams.get("pick") === "1";

  const [projects, setProjects] = useState<ProjectInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const redirected = useRef(false);

  useEffect(() => {
    if (!isReady || redirected.current) return;

    if (!forcePicker && START_PARAM_RE.test(startParam)) {
      redirected.current = true;
      router.replace(projectHref(startParam));
      return;
    }

    let cancelled = false;
    fetch("/api/projects", { headers: { "x-telegram-init-data": initData } })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          setError("Unauthorized. Open inside Telegram or set DEV_BYPASS_AUTH=true for local dev.");
          setProjects([]);
          return;
        }
        if (!res.ok) {
          setError("Could not load your projects.");
          setProjects([]);
          return;
        }
        const data = (await res.json()) as { projects: ProjectInfo[] };
        const list = data.projects ?? [];

        if (!forcePicker) {
          const last = readLastProject();
          const target =
            list.find((p) => p.id === last) ?? (list.length === 1 ? list[0] : undefined);
          if (target) {
            redirected.current = true;
            router.replace(projectHref(target.id));
            return;
          }
        }
        setProjects(list);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Network error.");
          setProjects([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [forcePicker, initData, isReady, router, startParam]);

  async function createProject(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-telegram-init-data": initData,
        },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        project?: ProjectInfo;
        error?: string;
      };
      if (!res.ok || !data.project) {
        setError(data.error ?? "Could not create the project.");
        return;
      }
      router.push(projectHref(data.project.id));
    } catch {
      setError("Network error.");
    } finally {
      setCreating(false);
    }
  }

  if (!isReady || projects === null) return <Centered>Loading…</Centered>;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 border-b border-[var(--tg-hint)]/15 bg-[var(--tg-header-bg)] px-4 py-3">
        <div className="mx-auto max-w-xl">
          <h1 className="text-lg font-bold text-[var(--tg-text)]">Projects</h1>
          <p className="text-xs text-[var(--tg-hint)]">
            Add the bot to a Telegram group to get a board for that group, or create a personal
            project below.
          </p>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 py-4">
        {error && (
          <p
            className="rounded-2xl border border-[var(--tg-destructive)]/40 bg-[var(--tg-destructive)]/10 px-4 py-3 text-sm text-[var(--tg-text)]"
            role="alert"
          >
            {error}
          </p>
        )}

        {projects.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {projects.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => router.push(projectHref(p.id))}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[var(--tg-hint)]/15 bg-[var(--tg-secondary-bg)] px-4 py-3 text-left"
                >
                  <FolderKanban size={20} className="shrink-0 text-[var(--tg-hint)]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-[var(--tg-text)]">
                      {p.name}
                    </span>
                    <span className="block text-xs text-[var(--tg-hint)]">
                      {p.telegramLinked ? "Telegram group" : "Personal"} · {p.role.toLowerCase()}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          !error && (
            <p className="text-center text-sm text-[var(--tg-hint)]">You have no projects yet.</p>
          )
        )}

        <form onSubmit={createProject} className="flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="New project name"
            aria-label="New project name"
            className="min-w-0 flex-1 rounded-xl border border-[var(--tg-hint)]/25 bg-[var(--tg-bg)] px-3 py-2 text-sm text-[var(--tg-text)] outline-none focus:border-[var(--tg-button)]"
          />
          <button
            type="submit"
            disabled={!name.trim() || creating}
            className="flex shrink-0 items-center gap-1 rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-50"
            style={{ backgroundColor: "var(--tg-button)", color: "var(--tg-button-text)" }}
          >
            <Plus size={16} /> {creating ? "Creating…" : "Create"}
          </button>
        </form>
      </main>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<Centered>Loading…</Centered>}>
      <ProjectPicker />
    </Suspense>
  );
}
