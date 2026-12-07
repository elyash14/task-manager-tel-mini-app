import { NextRequest, NextResponse } from "next/server";
import { requireProjectMember } from "@/lib/project-auth";
import { getAppFeatures } from "@/lib/app-features";

export async function GET(request: NextRequest) {
  const auth = await requireProjectMember(request);
  if (!auth.ok) return auth.response;
  const { project, membership } = auth.ctx;

  const features = getAppFeatures(project);
  return NextResponse.json({
    project: { id: project.id, name: project.name, role: membership.role },
    features,
  });
}
