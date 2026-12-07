"use client";

import { use, type ReactNode } from "react";
import { ProjectProvider } from "@/providers/ProjectProvider";

export default function ProjectLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  return (
    <ProjectProvider key={projectId} projectId={decodeURIComponent(projectId)}>
      {children}
    </ProjectProvider>
  );
}
