/**
 * Per-Project timing settings (migration 0060, owner ruling 2026-12-01).
 * No row means the defaults below; absence is never an error.
 */
export const COUNTDOWN_TARGETS = ["CEREMONY", "RECEPTION"] as const;
export type CountdownTarget = (typeof COUNTDOWN_TARGETS)[number];

export interface ProjectEventSettingsRecord {
  projectId: string;
  /** Staff opt-in: show each side's own RECEPTION on its card and calendar. */
  separateReception: boolean;
  countdownTarget: CountdownTarget;
}

export function isCountdownTarget(value: unknown): value is CountdownTarget {
  return typeof value === "string" && (COUNTDOWN_TARGETS as readonly string[]).includes(value);
}

export interface ProjectEventSettingsGateway<TClient> {
  /** `null` when the Project has no settings row (defaults apply). */
  getProjectEventSettings(client: TClient, projectId: string): Promise<ProjectEventSettingsRecord | null>;
}
