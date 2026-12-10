import { describe, expect, it } from "vitest";

import type { ScheduleSettings } from "@/db/schema";
import {
  asStoredSettings,
  isFrozen,
  withFreezeState,
} from "@/lib/schedule-settings";

const baseSettings: ScheduleSettings = {
  quizSize: 10,
  dailyGoal: 20,
  newPerQuiz: 5,
  maxNewPerDay: 15,
  pace: "normal",
  reviewsFirst: true,
  vectors: ["meaning", "pinyin"],
};

describe("schedule settings freeze metadata", () => {
  it("roundtrips a frozen state without mutating the input", () => {
    const frozenAt = "2026-12-10T08:00:00.000Z";
    const frozen = withFreezeState(baseSettings, true, frozenAt);

    expect(asStoredSettings(frozen).frozen).toBe(true);
    expect(asStoredSettings(frozen).frozenAt).toBe(frozenAt);
    expect(isFrozen(frozen)).toBe(true);
    expect(asStoredSettings(frozen)).toMatchObject(baseSettings);

    expect(baseSettings).not.toHaveProperty("frozen");
    expect(baseSettings).not.toHaveProperty("frozenAt");
  });

  it("handles frozenAt null while remaining frozen", () => {
    const frozen = withFreezeState(baseSettings, true, null);

    expect(asStoredSettings(frozen).frozen).toBe(true);
    expect(asStoredSettings(frozen).frozenAt).toBeNull();
    expect(isFrozen(frozen)).toBe(true);
  });

  it("tolerates missing and unknown keys", () => {
    expect(isFrozen(baseSettings)).toBe(false);

    const withExtra = {
      ...baseSettings,
      futureFlag: "ignored",
    } as unknown as ScheduleSettings;
    expect(asStoredSettings(withExtra)).toBe(withExtra);
    expect(isFrozen(withExtra)).toBe(false);

    const nonBooleanFrozen = {
      ...baseSettings,
      frozen: "true",
    } as unknown as ScheduleSettings;
    expect(isFrozen(nonBooleanFrozen)).toBe(false);
  });

  it("clears both freeze fields with withFreezeState(false)", () => {
    const frozen = withFreezeState(
      baseSettings,
      true,
      "2026-12-10T08:00:00.000Z",
    );
    const thawed = withFreezeState(frozen, false, null);

    expect(asStoredSettings(thawed).frozen).toBe(false);
    expect(asStoredSettings(thawed).frozenAt).toBeNull();
    expect(isFrozen(thawed)).toBe(false);
  });
});
