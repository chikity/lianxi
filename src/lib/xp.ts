/**
 * XP → level progression.
 *
 * Level `n` is the largest `n` (n ≥ 1) satisfying:
 *
 *   20 * n * (n - 1) <= xp
 *
 * so the cumulative thresholds are L1 @0, L2 @40, L3 @120, L4 @240,
 * L5 @400, L6 @600, L7 @840, L8 @1120, L9 @1440, L10 @1800 … Each
 * level transition `n → n+1` is `40 * n` XP wide.
 *
 * Pacing intent (renshuu-verified feel): a first study session
 * (~6 correct answers + one daily ≈ 50 XP) crosses L2's 40 XP
 * threshold *during* the first sitting — the immediate early win —
 * while later levels demand sustained practice (L5 ≈ a week of
 * solid daily study; L10 ≈ a month+). Fast at first, realistic after.
 */

function normalizeXp(xp: number): number {
  return Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
}

function threshold(level: number): number {
  return 20 * level * (level - 1);
}

/** Largest level whose cumulative threshold is ≤ xp (L1 starts at 0). */
export function levelForXp(xp: number): number {
  const safe = normalizeXp(xp);

  // Closed-form inverse of 20n(n-1); the loops below correct for rounding.
  let level = Math.max(
    1,
    Math.floor((1 + Math.sqrt(1 + (4 * safe) / 20)) / 2),
  );

  while (threshold(level + 1) <= safe) level += 1;
  while (level > 1 && threshold(level) > safe) level -= 1;

  return level;
}

/** XP accumulated inside the current level. */
export function xpIntoLevel(xp: number): number {
  const safe = normalizeXp(xp);
  return safe - threshold(levelForXp(safe));
}

/** XP width of the current level's transition to the next level (100 * level). */
export function xpForNextLevel(xp: number): number {
  return 40 * levelForXp(xp);
}
