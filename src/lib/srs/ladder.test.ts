import { describe, expect, it } from "vitest";
import {
  MASTERY_INTERVAL_DAYS,
  idealDueDate,
  nextMastery,
  pickDueDate,
} from "./ladder";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** 1-based month for readability. */
function utc(
  year: number,
  month: number,
  day: number,
  hours = 0,
  minutes = 0,
  seconds = 0,
  ms = 0,
): Date {
  return new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds, ms));
}

function dayKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

describe("MASTERY_INTERVAL_DAYS", () => {
  it("maps levels 0..9 to their day intervals", () => {
    expect(MASTERY_INTERVAL_DAYS).toEqual([
      0, 1, 2, 4, 9, 20, 45, 90, 150, 240,
    ]);
    expect(MASTERY_INTERVAL_DAYS).toHaveLength(10);
  });
});

describe("nextMastery", () => {
  it("advances one level on a correct answer", () => {
    expect(nextMastery(0, true)).toBe(1);
    expect(nextMastery(1, true)).toBe(2);
    expect(nextMastery(4, true)).toBe(5);
    expect(nextMastery(8, true)).toBe(9);
  });

  it("clamps correct answers at level 9", () => {
    expect(nextMastery(9, true)).toBe(9);
  });

  it("drops two levels on a wrong answer", () => {
    expect(nextMastery(9, false)).toBe(7);
    expect(nextMastery(5, false)).toBe(3);
    expect(nextMastery(3, false)).toBe(1);
  });

  it("clamps wrong answers at level 0", () => {
    expect(nextMastery(2, false)).toBe(0);
    expect(nextMastery(1, false)).toBe(0);
    expect(nextMastery(0, false)).toBe(0);
  });
});

describe("idealDueDate", () => {
  const answeredAt = utc(2026, 1, 15, 8, 30, 15, 250);

  it("returns answeredAt itself for level 0", () => {
    expect(idealDueDate(answeredAt, 0).getTime()).toBe(answeredAt.getTime());
  });

  it("does not mutate or alias the input date", () => {
    const result = idealDueDate(answeredAt, 0);
    expect(result).not.toBe(answeredAt);
    expect(answeredAt.getTime()).toBe(utc(2026, 1, 15, 8, 30, 15, 250).getTime());
  });

  it("adds the level interval in days", () => {
    expect(idealDueDate(answeredAt, 1).getTime()).toBe(
      answeredAt.getTime() + 1 * MS_PER_DAY,
    );
    expect(idealDueDate(answeredAt, 2).getTime()).toBe(
      answeredAt.getTime() + 2 * MS_PER_DAY,
    );
    expect(idealDueDate(answeredAt, 5).getTime()).toBe(
      answeredAt.getTime() + 20 * MS_PER_DAY,
    );
    expect(idealDueDate(answeredAt, 9).getTime()).toBe(
      answeredAt.getTime() + 240 * MS_PER_DAY,
    );
  });

  it("clamps out-of-range levels to the ladder", () => {
    expect(idealDueDate(answeredAt, 12).getTime()).toBe(
      answeredAt.getTime() + 240 * MS_PER_DAY,
    );
    expect(idealDueDate(answeredAt, -3).getTime()).toBe(answeredAt.getTime());
  });
});

describe("pickDueDate", () => {
  const ideal = utc(2026, 1, 15, 12, 45, 30, 100);

  it("returns the ideal date for an empty histogram", () => {
    const result = pickDueDate(ideal, 9, new Map());
    expect(result.getTime()).toBe(ideal.getTime());
    expect(result.getUTCHours()).toBe(12);
  });

  it("only considers the ideal day when intervalDays is 0", () => {
    const histogram = new Map<string, number>([
      ["2026-01-14", 0],
      ["2026-01-15", 99],
      ["2026-01-16", 0],
    ]);
    const result = pickDueDate(ideal, 0, histogram);
    expect(dayKey(result)).toBe("2026-01-15");
    expect(result.getTime()).toBe(ideal.getTime());
  });

  it("keeps a 1-day interval on its ideal day even when adjacent days are empty", () => {
    // Regression for the old ceil-based bracket: with interval 1, ceil(0.15)
    // widened to ±1 and the empty adjacent day could win, scheduling a level-1
    // term hours later on the same day. round(0.15) = 0 keeps a single day.
    const histogram = new Map<string, number>([["2026-01-15", 7]]);

    for (const intervalDays of [1, 2]) {
      const result = pickDueDate(ideal, intervalDays, histogram);
      expect(dayKey(result)).toBe("2026-01-15");
      expect(result.getTime()).toBe(ideal.getTime());
    }
  });

  it("starts spreading only once the rounded bracket allows a neighbour", () => {
    // interval 4 → round(0.6) = 1, so an empty ±1 day can beat a loaded ideal.
    const histogram = new Map<string, number>([["2026-01-15", 7]]);
    const result = pickDueDate(ideal, 4, histogram);
    expect(dayKey(result)).toBe("2026-01-14"); // earlier of the ±1 tie
  });

  it("picks the least-loaded day inside the bracket", () => {
    // interval 20 → round(3.0) = 3 days on each side.
    const histogram = new Map<string, number>([
      ["2026-01-12", 5],
      ["2026-01-13", 1],
      ["2026-01-14", 4],
      ["2026-01-15", 3],
      ["2026-01-16", 0],
      ["2026-01-17", 2],
      ["2026-01-18", 6],
    ]);
    const result = pickDueDate(ideal, 20, histogram);
    expect(dayKey(result)).toBe("2026-01-16");
    // Time-of-day from the ideal date is preserved.
    expect(result.getUTCHours()).toBe(12);
    expect(result.getUTCMinutes()).toBe(45);
    expect(result.getUTCSeconds()).toBe(30);
    expect(result.getUTCMilliseconds()).toBe(100);
  });

  it("breaks count ties toward the day closest to ideal", () => {
    // Lowest count 0 appears at −1 and +2; −1 is closer.
    const histogram = new Map<string, number>([
      ["2026-01-12", 4],
      ["2026-01-13", 4],
      ["2026-01-14", 0],
      ["2026-01-15", 5],
      ["2026-01-16", 4],
      ["2026-01-17", 0],
      ["2026-01-18", 4],
    ]);
    const result = pickDueDate(ideal, 20, histogram);
    expect(dayKey(result)).toBe("2026-01-14");
  });

  it("breaks equal-distance ties toward the earlier day", () => {
    // interval 9 → round(1.35) = 1; −1 and +1 both have count 0.
    const histogram = new Map<string, number>([
      ["2026-01-14", 0],
      ["2026-01-15", 5],
      ["2026-01-16", 0],
    ]);
    const result = pickDueDate(ideal, 9, histogram);
    expect(dayKey(result)).toBe("2026-01-14");
  });

  it("ignores histogram days outside the bracket", () => {
    // interval 1 → round(0.15) = 0, a single-day bracket. Empty/loaded days on
    // either side must not win over the ideal day.
    const histogram = new Map<string, number>([
      ["2026-01-11", 0],
      ["2026-01-13", 9],
      ["2026-01-19", 0],
    ]);
    const result = pickDueDate(ideal, 1, histogram);
    expect(dayKey(result)).toBe("2026-01-15");
  });

  it("honors bracket bounds and can pick an edge day", () => {
    // interval 10 → round(1.5) = 2 days each side.
    const histogram = new Map<string, number>([
      ["2026-01-11", 0], // outside (ideal − 4)
      ["2026-01-13", 0], // inside edge (ideal − 2)
      ["2026-01-14", 5],
      ["2026-01-15", 1],
      ["2026-01-16", 5],
      ["2026-01-17", 2],
      ["2026-01-19", 0], // outside (ideal + 4)
    ]);
    const result = pickDueDate(ideal, 10, histogram);
    expect(dayKey(result)).toBe("2026-01-13");
  });

  it("handles month rollover on UTC days", () => {
    const lateJanuary = utc(2026, 1, 31, 23, 30);
    const histogram = new Map<string, number>([
      ["2026-01-30", 7],
      ["2026-01-31", 5],
      ["2026-02-01", 0],
    ]);
    const result = pickDueDate(lateJanuary, 6, histogram);
    expect(dayKey(result)).toBe("2026-02-01");
    expect(result.getUTCHours()).toBe(23);
    expect(result.getUTCMinutes()).toBe(30);
  });

  it("returns the ideal day when every bracketed day is equally loaded", () => {
    const histogram = new Map<string, number>([
      ["2026-01-12", 2],
      ["2026-01-13", 2],
      ["2026-01-14", 2],
      ["2026-01-15", 2],
      ["2026-01-16", 2],
      ["2026-01-17", 2],
      ["2026-01-18", 2],
    ]);
    const result = pickDueDate(ideal, 14, histogram);
    expect(result.getTime()).toBe(ideal.getTime());
  });

  it("skips holidays when the bracket has non-holiday alternatives", () => {
    // interval 20 → ±3 days. The ideal day itself is a holiday.
    const histogram = new Map<string, number>([
      ["2026-01-12", 10],
      ["2026-01-13", 10],
      ["2026-01-14", 10],
      ["2026-01-15", 10],
      ["2026-01-16", 10],
      ["2026-01-17", 10],
      ["2026-01-18", 10],
    ]);
    const result = pickDueDate(ideal, 20, histogram, [
      "2026-01-15",
      "2026-01-16",
    ]);

    // Jan 14 is the closest non-holiday day to the ideal.
    expect(dayKey(result)).toBe("2026-01-14");
  });

  it("never chooses an empty holiday over a loaded non-holiday day", () => {
    // The two empty days (0) are holidays; the least-loaded non-holiday day is
    // Jan 14 with 5. Holidays are excluded from the candidate set entirely.
    const histogram = new Map<string, number>([
      ["2026-01-12", 10],
      ["2026-01-13", 10],
      ["2026-01-14", 5],
      ["2026-01-15", 0],
      ["2026-01-16", 0],
      ["2026-01-17", 10],
      ["2026-01-18", 10],
    ]);
    const result = pickDueDate(ideal, 20, histogram, [
      "2026-01-15",
      "2026-01-16",
    ]);

    expect(dayKey(result)).toBe("2026-01-14");
  });

  it("falls back to the normal rules when the entire bracket is holidays", () => {
    // interval 20 → Jan 12..18; make every day a holiday. The least-loaded
    // day (Jan 16 with 0) must still win, holiday or not.
    const holidays = [
      "2026-01-12",
      "2026-01-13",
      "2026-01-14",
      "2026-01-15",
      "2026-01-16",
      "2026-01-17",
      "2026-01-18",
    ];
    const histogram = new Map<string, number>([
      ["2026-01-12", 3],
      ["2026-01-13", 3],
      ["2026-01-14", 3],
      ["2026-01-15", 5],
      ["2026-01-16", 0],
      ["2026-01-17", 3],
      ["2026-01-18", 3],
    ]);
    const result = pickDueDate(ideal, 20, histogram, holidays);

    expect(dayKey(result)).toBe("2026-01-16");
  });

  it("falls back when a single-day bracket is a holiday", () => {
    // interval 1 → delta 0; there is no alternative day to move to.
    const result = pickDueDate(ideal, 1, new Map(), ["2026-01-15"]);
    expect(dayKey(result)).toBe("2026-01-15");
    expect(result.getTime()).toBe(ideal.getTime());
  });

  it("is unchanged when holidayDays is empty or omitted", () => {
    const histogram = new Map<string, number>([
      ["2026-01-12", 3],
      ["2026-01-13", 3],
      ["2026-01-14", 3],
      ["2026-01-15", 5],
      ["2026-01-16", 0],
      ["2026-01-17", 3],
      ["2026-01-18", 3],
    ]);

    const omitted = pickDueDate(ideal, 20, histogram);
    const empty = pickDueDate(ideal, 20, histogram, []);

    expect(dayKey(omitted)).toBe("2026-01-16");
    expect(empty.getTime()).toBe(omitted.getTime());
  });
});
