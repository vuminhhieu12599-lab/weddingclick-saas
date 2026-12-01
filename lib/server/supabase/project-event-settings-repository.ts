import type { SupabaseClient } from "@supabase/supabase-js";

import type { ProjectEventSettingsWriteGateway } from "../project-event-settings/manage-project-event-settings";
import {
  isCountdownTarget,
  type ProjectEventSettingsGateway,
  type ProjectEventSettingsRecord,
} from "../project-event-settings/project-event-settings-types";

/**
 * Production gateways for `project_event_settings` (migration 0060): direct
 * RLS statements with a staff-scoped client only (`is_staff()` policies are
 * the enforcement). No row → `null`; an unexpected shape fails loudly.
 */
const COLUMNS = "project_id, separate_reception, countdown_target";

function toRecord(row: unknown, projectId: string): ProjectEventSettingsRecord {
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
}

export const supabaseProjectEventSettingsGateway: ProjectEventSettingsGateway<SupabaseClient> = {
  async getProjectEventSettings(client, projectId) {
    const { data, error } = await client.from("project_event_settings").select(COLUMNS).eq("project_id", projectId).maybeSingle();
    if (error !== null) throw new Error("Failed to load project event settings");
    return data === null ? null : toRecord(data, projectId);
  },
};

export const supabaseProjectEventSettingsWriteGateway: ProjectEventSettingsWriteGateway<SupabaseClient> = {
  ...supabaseProjectEventSettingsGateway,

  async projectExists(client, projectId) {
    const { data, error } = await client.from("projects").select("id").eq("id", projectId).maybeSingle();
    if (error !== null) throw new Error("Failed to query project");
    return data !== null;
  },

  async upsertProjectEventSettings(client, settings) {
    const { data, error } = await client
      .from("project_event_settings")
      .upsert(
        {
          project_id: settings.projectId,
          separate_reception: settings.separateReception,
          countdown_target: settings.countdownTarget,
        },
        { onConflict: "project_id" },
      )
      .select(COLUMNS)
      .single();
    if (error !== null) throw new Error("Failed to save project event settings");
    return toRecord(data, settings.projectId);
  },
};
