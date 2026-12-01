import { parseBearerToken } from "../auth/bearer-token";
import { StaffAuthError } from "../auth/staff-auth-error";
import { requireStaff, type StaffAuthGateway, type StaffContext } from "../auth/staff-context";
import { ApiError, apiErrorStatus } from "../errors/api-error";
import {
  getProjectEventSettingsForStaff,
  saveProjectEventSettings,
  type ProjectEventSettingsWriteGateway,
} from "../project-event-settings/manage-project-event-settings";
import type { ProjectEventSettingsRecord } from "../project-event-settings/project-event-settings-types";

/**
 * Pure, framework-agnostic handlers backing the staff event-settings endpoints
 * (separate reception / countdown target) — mirrors lib/server/routes/project-dress-code.ts.
 */

export interface ApiResult<TBody> {
  status: 200 | 201 | 400 | 401 | 403 | 404 | 409 | 410 | 422 | 500;
  body: TBody | { error: string };
}

function toErrorResult(error: unknown, logLabel: string): ApiResult<never> {
  if (error instanceof StaffAuthError) {
    if (error.kind === "UNAUTHENTICATED") {
      return { status: 401, body: { error: error.message } };
    }
    if (error.kind === "FORBIDDEN") {
      return { status: 403, body: { error: error.message } };
    }
    return { status: 500, body: { error: "Internal server error" } };
  }

  if (error instanceof ApiError) {
    if (error.kind === "INTERNAL") {
      return { status: 500, body: { error: "Internal server error" } };
    }
    return { status: apiErrorStatus(error.kind), body: { error: error.message } };
  }

  console.error(logLabel);
  return { status: 500, body: { error: "Internal server error" } };
}

/** Bearer parse + requireStaff, then the use case; errors map to the frozen error model. */
async function runStaffRequest<TClient, TBody>(
  authorizationHeader: string | null,
  authGateway: StaffAuthGateway<TClient>,
  successStatus: 200 | 201,
  logLabel: string,
  run: (staff: StaffContext<TClient>) => Promise<TBody>,
): Promise<ApiResult<TBody>> {
  const token = parseBearerToken(authorizationHeader);
  if (!token) {
    return { status: 401, body: { error: "Missing or malformed Authorization header" } };
  }
  try {
    const staff = await requireStaff(token, authGateway);
    return { status: successStatus, body: await run(staff) };
  } catch (error) {
    return toErrorResult(error, logLabel);
  }
}

/** GET /api/v2/internal/projects/[id]/event-settings — the Project's settings, defaults when none saved. */
export function handleGetProjectEventSettingsRequest<TClient>(
  authorizationHeader: string | null,
  projectId: string,
  authGateway: StaffAuthGateway<TClient>,
  gateway: ProjectEventSettingsWriteGateway<TClient>,
): Promise<ApiResult<{ data: ProjectEventSettingsRecord }>> {
  return runStaffRequest(authorizationHeader, authGateway, 200, "[handleGetProjectEventSettingsRequest] Unexpected error", async (staff) => ({
    data: await getProjectEventSettingsForStaff(projectId, staff, gateway),
  }));
}

/** PUT /api/v2/internal/projects/[id]/event-settings — full replace of both settings. */
export function handleSaveProjectEventSettingsRequest<TClient>(
  authorizationHeader: string | null,
  projectId: string,
  rawBody: unknown,
  authGateway: StaffAuthGateway<TClient>,
  gateway: ProjectEventSettingsWriteGateway<TClient>,
): Promise<ApiResult<{ data: ProjectEventSettingsRecord }>> {
  return runStaffRequest(authorizationHeader, authGateway, 200, "[handleSaveProjectEventSettingsRequest] Unexpected error", async (staff) => ({
    data: await saveProjectEventSettings(projectId, rawBody, staff, gateway),
  }));
}
