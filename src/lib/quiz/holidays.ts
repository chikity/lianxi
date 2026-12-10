/**
 * Holiday-day helpers. Stored inside `schedules.settings` jsonb (no migration)
 * as UTC "YYYY-MM-DD" strings; the engine's pickDueDate uses them to avoid
 * placing new reviews on those days.
 */
import type { ScheduleSettings } from "@/db/schema";

export const MAX_HOLIDAY_DAYS = 30;

const HOLIDAY_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type HolidayAwareSettings = ScheduleSettings & {
  holidayDays?: string[];
};

/** True for a real calendar day written as UTC "YYYY-MM-DD". */
export function isValidHolidayDate(value: string): boolean {
  if (!HOLIDAY_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === value;
}

/** Read validated holiday days off a settings blob (missing/bad → []). */
export function holidayDaysOf(
  settings: ScheduleSettings | null | undefined,
): string[] {
  const raw = (settings as HolidayAwareSettings | null | undefined)?.holidayDays;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (day): day is string =>
      typeof day === "string" && isValidHolidayDate(day),
  );
}

/** Write holiday days back into settings, keeping the row's settings type. */
export function withHolidayDays(
  settings: ScheduleSettings,
  holidayDays: string[],
): ScheduleSettings {
  const unique = Array.from(new Set(holidayDays.filter(isValidHolidayDate)))
    .sort()
    .slice(0, MAX_HOLIDAY_DAYS);
  return { ...settings, holidayDays: unique } as ScheduleSettings;
}

/** Next UTC calendar day as "YYYY-MM-DD" (relative to `now`). */
export function nextUtcDayKey(now: Date = new Date()): string {
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  );
  return next.toISOString().slice(0, 10);
}
