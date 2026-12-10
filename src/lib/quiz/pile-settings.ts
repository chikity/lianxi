/**
 * Pile-settings view helpers.
 *
 * The new knobs live in `schedules.settings` jsonb (no migration), alongside
 * the original ScheduleSettings fields. Reads normalize legacy rows that
 * predate the knobs; writes merge without dropping unrelated keys
 * (vectors, frozen, holidayDays, …).
 */
import type { ScheduleSettings } from "@/db/schema";
import type { NewTermOrder } from "@/lib/srs";

export type PileSettingsView = {
  quizSize: number;
  newPerQuiz: number;
  maxNewPerDay: number;
  newTermOrder: NewTermOrder;
  mixInMax: number;
  pace: ScheduleSettings["pace"];
  reviewsFirst: boolean;
};

export type PileSettingsPatch = Partial<PileSettingsView>;

type ExtendedSettings = ScheduleSettings & {
  newTermOrder?: NewTermOrder;
  mixInMax?: number;
};

const NEW_TERM_ORDERS: readonly NewTermOrder[] = ["list", "random", "reverse"];

export function isNewTermOrder(value: unknown): value is NewTermOrder {
  return (
    typeof value === "string" &&
    (NEW_TERM_ORDERS as readonly string[]).includes(value)
  );
}

function nonNegativeInt(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.trunc(value)
    : fallback;
}

export function pileSettingsOf(
  settings: ScheduleSettings | null | undefined,
): PileSettingsView {
  const extended = settings as ExtendedSettings | null | undefined;
  return {
    quizSize: nonNegativeInt(settings?.quizSize, 10),
    newPerQuiz: nonNegativeInt(settings?.newPerQuiz, 6),
    maxNewPerDay: nonNegativeInt(settings?.maxNewPerDay, 20),
    newTermOrder: isNewTermOrder(extended?.newTermOrder)
      ? extended.newTermOrder
      : "list",
    mixInMax: nonNegativeInt(extended?.mixInMax, 0),
    pace:
      settings?.pace === "relaxed" ||
      settings?.pace === "review_only" ||
      settings?.pace === "normal"
        ? settings.pace
        : "normal",
    reviewsFirst:
      typeof settings?.reviewsFirst === "boolean" ? settings.reviewsFirst : true,
  };
}

/** Merge pile-knob patches into settings, preserving every other key. */
export function withPileSettings(
  settings: ScheduleSettings,
  patch: PileSettingsPatch,
): ScheduleSettings {
  return { ...settings, ...patch } as ScheduleSettings;
}
