import { NextResponse } from "next/server";

import { supabaseStaffAuthGateway } from "../../../../../../../lib/server/auth/staff-auth-gateway";
import {
  handleGetProjectEventSettingsRequest,
  handleSaveProjectEventSettingsRequest,
} from "../../../../../../../lib/server/routes/project-event-settings";
import { supabaseProjectEventSettingsWriteGateway } from "../../../../../../../lib/server/supabase/project-event-settings-repository";

/** GET /api/v2/internal/projects/[id]/event-settings — separate reception + countdown target (defaults when unset). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await handleGetProjectEventSettingsRequest(
    request.headers.get("authorization"),
    id,
    supabaseStaffAuthGateway,
    supabaseProjectEventSettingsWriteGateway,
  );
  return NextResponse.json(result.body, { status: result.status });
}

/** PUT /api/v2/internal/projects/[id]/event-settings — replace both settings. */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
  }
  const result = await handleSaveProjectEventSettingsRequest(
    request.headers.get("authorization"),
    id,
    rawBody,
    supabaseStaffAuthGateway,
    supabaseProjectEventSettingsWriteGateway,
  );
  return NextResponse.json(result.body, { status: result.status });
}
