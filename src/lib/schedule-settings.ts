import type { ScheduleSettings } from "@/db/schema";

/**
 * Freeze metadata lives inside the `schedules.settings` jsonb (no migration),
 * so reads need a narrow widening of the schema's `ScheduleSettings` type.
 */
export type StoredScheduleSettings = ScheduleSettings & {
  frozen?: boolean;
  frozenAt?: string | null;
};

export function asStoredSettings(
  settings: ScheduleSettings,
): StoredScheduleSettings {
  return settings as StoredScheduleSettings;
}

export function isFrozen(settings: ScheduleSettings): boolean {
  return asStoredSettings(settings).frozen === true;
}

/** Write freeze metadata into the settings jsonb while keeping the row type. */
export function withFreezeState(
  settings: ScheduleSettings,
  frozen: boolean,
  frozenAt: string | null,
): ScheduleSettings {
  return { ...settings, frozen, frozenAt } as ScheduleSettings;
}
