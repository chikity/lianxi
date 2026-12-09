/**
 * XP → level progression.
 *
 * Level `n` is the largest `n` (n ≥ 1) satisfying:
 *
 *   50 * n * (n - 1) <= xp
 *
 * so the cumulative thresholds are L1 @0, L2 @100, L3 @300, L4 @600,
 * L5 @1000, … Each level transition `n → n+1` is `100 * n` XP wide.
 * The level is unbounded above.
 */

function normalizeXp(xp: number): number {
  return Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
}

function threshold(level: number): number {
  return 50 * level * (level - 1);
}

/** Largest level whose cumulative threshold is ≤ xp (L1 starts at 0). */
export function levelForXp(xp: number): number {
  const safe = normalizeXp(xp);

  // Closed-form inverse of 50n(n-1); the loops below correct for rounding.
  let level = Math.max(
    1,
    Math.floor((1 + Math.sqrt(1 + (4 * safe) / 50)) / 2),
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
  return 100 * levelForXp(xp);
}
