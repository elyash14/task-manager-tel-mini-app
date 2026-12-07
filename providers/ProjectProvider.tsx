"use client";

import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useUser } from "@/providers/TelegramProvider";

export type ProjectRole = "OWNER" | "ADMIN" | "MEMBER";

export interface ProjectInfo {
  id: string;
  name: string;
  role: ProjectRole;
  telegramLinked: boolean;
}

interface ProjectContextValue {
  projectId: string;
  project: ProjectInfo | null;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

const LAST_PROJECT_KEY = "tg-tasks:last-project";

export function rememberLastProject(projectId: string) {
  try {
    window.localStorage.setItem(LAST_PROJECT_KEY, projectId);
  } catch {
    /* storage may be unavailable */
  }
}

export function readLastProject(): string | null {
  try {
    return window.localStorage.getItem(LAST_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function forgetLastProject() {
  try {
    window.localStorage.removeItem(LAST_PROJECT_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * `fetch` wrapper that adds the Telegram initData header and, inside a project
 * route, the `x-project-id` header the API uses to scope every request.
 */
export function useApi() {
  const { initData } = useUser();
  const ctx = useContext(ProjectContext);
  const projectId = ctx?.projectId ?? null;

  return useCallback(
    (input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (!headers.has("x-telegram-init-data")) {
        headers.set("x-telegram-init-data", initData);
      }
      if (projectId && !headers.has("x-project-id")) {
        headers.set("x-project-id", projectId);
      }
      return fetch(input, { ...init, headers });
    },
    [initData, projectId]
  );
}

/** Current project and a helper to build links inside it (`projectPath("/members")`). */
export function useProject() {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error("useProject must be used inside a project route");
  const { projectId, project } = ctx;
  const base = `/p/${encodeURIComponent(projectId)}`;
  const projectPath = useCallback((sub = "") => `${base}${sub}`, [base]);
  return { projectId, project, projectPath };
}

function CenteredMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-sm text-[var(--tg-hint)]">
      {children}
    </div>
  );
}

/**
 * Loads the project for `/p/[projectId]/…` routes and checks membership.
 * Render with `key={projectId}` so switching projects resets all page state.
 */
export function ProjectProvider({
  projectId,
  children,
}: {
  projectId: string;
  children: ReactNode;
}) {
  const { initData, isReady } = useUser();
  const [project, setProject] = useState<ProjectInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isReady) return;
    let cancelled = false;
    fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
      headers: { "x-telegram-init-data": initData },
    })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          setError("Unauthorized. Open inside Telegram or set DEV_BYPASS_AUTH=true for local dev.");
          return;
        }
        if (res.status === 403 || res.status === 404) {
          forgetLastProject();
          setError(
            res.status === 403
              ? "You are not a member of this project. Join its Telegram group, then open it again."
              : "This project does not exist or was archived."
          );
          return;
        }
        if (!res.ok) {
          setError("Could not load the project.");
          return;
        }
        const data = (await res.json()) as { project: ProjectInfo };
        setProject(data.project);
        rememberLastProject(data.project.id);
      })
      .catch(() => {
        if (!cancelled) setError("Network error.");
      });
    return () => {
      cancelled = true;
    };
  }, [initData, isReady, projectId]);

  if (error) {
    return (
      <CenteredMessage>
        <p className="text-[var(--tg-text)]">{error}</p>
        <Link href="/?pick=1" className="font-medium text-[var(--tg-link)]">
          Choose another project
        </Link>
      </CenteredMessage>
    );
  }

  if (!project) {
    return <CenteredMessage>Loading…</CenteredMessage>;
  }

  return (
    <ProjectContext.Provider value={{ projectId, project }}>
      {children}
    </ProjectContext.Provider>
  );
}
