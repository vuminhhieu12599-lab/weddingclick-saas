import type { StaffContext } from "../auth/staff-context";
import { ApiError } from "../errors/api-error";
import { isValidUuid } from "../validation/uuid";
import {
  isCountdownTarget,
  type ProjectEventSettingsGateway,
  type ProjectEventSettingsRecord,
} from "./project-event-settings-types";

/**
 * Staff use cases for `project_event_settings` (migration 0060). Draft data
 * only: nothing here touches invitation versions or publish state; a change
 * reaches guests only after a new review version is published.
 */
export interface ProjectEventSettingsWriteGateway<TClient> extends ProjectEventSettingsGateway<TClient> {
  projectExists(client: TClient, projectId: string): Promise<boolean>;
  upsertProjectEventSettings(client: TClient, settings: ProjectEventSettingsRecord): Promise<ProjectEventSettingsRecord>;
}

/** Defaults when the Project has no row: today's behaviour. */
export function defaultProjectEventSettings(projectId: string): ProjectEventSettingsRecord {
  return { projectId, separateReception: false, countdownTarget: "CEREMONY" };
}

async function requireProject<TClient>(
  rawProjectId: string,
  staff: StaffContext<TClient>,
  gateway: Pick<ProjectEventSettingsWriteGateway<TClient>, "projectExists">,
): Promise<string> {
  if (!isValidUuid(rawProjectId)) {
    throw new ApiError("BAD_REQUEST", "Project id must be a valid UUID");
  }
  const projectId = rawProjectId.toLowerCase();
  if (!(await gateway.projectExists(staff.supabase, projectId))) {
    throw new ApiError("NOT_FOUND", "Project not found");
  }
  return projectId;
}

export function validateSaveProjectEventSettingsInput(rawBody: unknown): {
  separateReception: boolean;
  countdownTarget: ProjectEventSettingsRecord["countdownTarget"];
} {
  if (typeof rawBody !== "object" || rawBody === null || Array.isArray(rawBody)) {
    throw new ApiError("BAD_REQUEST", "Request body must be a JSON object");
  }
  const body = rawBody as Record<string, unknown>;
  const unknownKey = Object.keys(body).find((key) => key !== "separateReception" && key !== "countdownTarget");
  if (unknownKey !== undefined) {
    throw new ApiError("BAD_REQUEST", `Unknown field: ${unknownKey}`);
  }
  if (typeof body.separateReception !== "boolean") {
    throw new ApiError("BAD_REQUEST", "separateReception must be a boolean");
  }
  if (!isCountdownTarget(body.countdownTarget)) {
    throw new ApiError("BAD_REQUEST", "countdownTarget must be CEREMONY or RECEPTION");
  }
  return { separateReception: body.separateReception, countdownTarget: body.countdownTarget };
}

export async function getProjectEventSettingsForStaff<TClient>(
  rawProjectId: string,
  staff: StaffContext<TClient>,
  gateway: ProjectEventSettingsWriteGateway<TClient>,
): Promise<ProjectEventSettingsRecord> {
  const projectId = await requireProject(rawProjectId, staff, gateway);
  return (await gateway.getProjectEventSettings(staff.supabase, projectId)) ?? defaultProjectEventSettings(projectId);
}

export async function saveProjectEventSettings<TClient>(
  rawProjectId: string,
  rawBody: unknown,
  staff: StaffContext<TClient>,
  gateway: ProjectEventSettingsWriteGateway<TClient>,
): Promise<ProjectEventSettingsRecord> {
  const projectId = await requireProject(rawProjectId, staff, gateway);
  const input = validateSaveProjectEventSettingsInput(rawBody);
  return gateway.upsertProjectEventSettings(staff.supabase, { projectId, ...input });
}
