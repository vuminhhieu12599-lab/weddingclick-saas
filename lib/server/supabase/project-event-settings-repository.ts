import type { SupabaseClient } from "@supabase/supabase-js";

import {
  isCountdownTarget,
  type ProjectEventSettingsGateway,
  type ProjectEventSettingsRecord,
} from "../project-event-settings/project-event-settings-types";

/**
 * Production ProjectEventSettingsGateway: a direct RLS SELECT on
 * `project_event_settings` (migration 0060) with a staff-scoped client.
 * No row → `null`; an unexpected shape fails loudly.
 */
export const supabaseProjectEventSettingsGateway: ProjectEventSettingsGateway<SupabaseClient> = {
  async getProjectEventSettings(client, projectId): Promise<ProjectEventSettingsRecord | null> {
    const { data, error } = await client
      .from("project_event_settings")
      .select("project_id, separate_reception, countdown_target")
      .eq("project_id", projectId)
      .maybeSingle();
    if (error !== null) throw new Error(`Failed to load project event settings: ${error.message}`);
    if (data === null) return null;
    const row: unknown = data;
    if (
      typeof row !== "object" ||
      row === null ||
      !("project_id" in row) ||
      row.project_id !== projectId ||
      !("separate_reception" in row) ||
      typeof row.separate_reception !== "boolean" ||
      !("countdown_target" in row) ||
      !isCountdownTarget(row.countdown_target)
    ) {
      throw new Error("Unexpected result shape from the database");
    }
    return { projectId, separateReception: row.separate_reception, countdownTarget: row.countdown_target };
  },
};
