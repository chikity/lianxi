/**
 * Mastery ladder and anti-clumping review scheduler.
 *
 * Pure functions only: no I/O and no imports outside this module. Mastery is
 * stored per (user, term, vector); this file only knows about levels and dates.
 */

/**
 * Days until the next review for mastery levels 0–9.
 *
 * Index 0 is 0: new/unseen terms are quizzed immediately. Levels 1..9 map to
 * 1, 2, 4, 9, 20, 45, 90, 150, 240 days.
 */
export const MASTERY_INTERVAL_DAYS: readonly number[] = Object.freeze([
  0, 1, 2, 4, 9, 20, 45, 90, 150, 240,
]);

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function clampMasteryLevel(level: number): number {
  if (!Number.isFinite(level)) return 0;
  return Math.min(9, Math.max(0, Math.trunc(level)));
}

/**
 * Apply one graded answer to a mastery level.
 *
 * correct → min(9, level + 1)
 * wrong   → max(0, level − 2)
 */
export function nextMastery(level: number, correct: boolean): number {
  return correct ? Math.min(9, level + 1) : Math.max(0, level - 2);
}

/**
 * The ideal next-review date after an answer.
 *
 * `answeredAt + MASTERY_INTERVAL_DAYS[newLevel]` days. Level 0 resolves to
 * `answeredAt` itself (the returned Date is a clone, never the same object).
 */
export function idealDueDate(answeredAt: Date, newLevel: number): Date {
  const level = clampMasteryLevel(newLevel);
  const days = MASTERY_INTERVAL_DAYS[level] ?? 0;
  return new Date(answeredAt.getTime() + days * MS_PER_DAY);
}

function utcDayStart(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

/** UTC day key in the canonical "YYYY-MM-DD" form. */
function utcDayKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Anti-clumping scheduler.
 *
 * Computes a ±round(15% of `intervalDays`) day bracket around `ideal` and picks
 * the day in that bracket with the fewest terms already due. Ties go to the
 * day closest to `ideal`; further ties go to the earlier day. Days missing
 * from `histogram` count as 0, and histogram entries outside the bracket are
 * ignored. An empty histogram therefore returns `ideal`.
 *
 * `holidayDays` (UTC "YYYY-MM-DD" keys) are excluded from the candidate set so
 * due dates are not placed on pre-declared no-review days. This is placement
 * only: terms already due still serve on holidays. If every day in the bracket
 * is a holiday (or no holidays are supplied), the normal rules apply unchanged.
 *
 * All day math is UTC. The chosen day keeps `ideal`'s time-of-day component,
 * so the result is `ideal` unchanged when the ideal day wins.
 */
export function pickDueDate(
  ideal: Date,
  intervalDays: number,
  histogram: Map<string, number>,
  holidayDays?: readonly string[],
): Date {
  const idealDay = utcDayStart(ideal);
  const safeInterval = Number.isFinite(intervalDays) ? Math.abs(intervalDays) : 0;
  const delta = Math.max(0, Math.round(safeInterval * 0.15));
  const holidays = new Set(holidayDays ?? []);

  const bracket: number[] = [];
  for (let offset = -delta; offset <= delta; offset++) {
    bracket.push(offset);
  }

  const nonHolidayCandidates = bracket.filter(
    (offset) =>
      !holidays.has(
        utcDayKey(new Date(idealDay.getTime() + offset * MS_PER_DAY)),
      ),
  );
  // An all-holiday bracket has no alternative: fall back to the full bracket
  // so an item is still scheduled rather than dropped.
  const candidates =
    nonHolidayCandidates.length > 0 ? nonHolidayCandidates : bracket;

  let bestOffset = candidates[0] ?? 0;
  let bestCount =
    histogram.get(
      utcDayKey(new Date(idealDay.getTime() + bestOffset * MS_PER_DAY)),
    ) ?? 0;
  let bestDistance = Math.abs(bestOffset);

  for (const offset of candidates) {
    const candidate = new Date(idealDay.getTime() + offset * MS_PER_DAY);
    const count = histogram.get(utcDayKey(candidate)) ?? 0;
    const distance = Math.abs(offset);

    const isBetter =
      count < bestCount || (count === bestCount && distance < bestDistance);

    if (isBetter) {
      bestOffset = offset;
      bestCount = count;
      bestDistance = distance;
    }
  }

  const chosenDay = new Date(idealDay.getTime() + bestOffset * MS_PER_DAY);
  return new Date(
    Date.UTC(
      chosenDay.getUTCFullYear(),
      chosenDay.getUTCMonth(),
      chosenDay.getUTCDate(),
      ideal.getUTCHours(),
      ideal.getUTCMinutes(),
      ideal.getUTCSeconds(),
      ideal.getUTCMilliseconds(),
    ),
  );
}
