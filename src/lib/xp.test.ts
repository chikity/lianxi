import { describe, expect, it } from "vitest";

import {
  levelForXp,
  xpForNextLevel,
  xpIntoLevel,
} from "@/lib/xp";

describe("levelForXp", () => {
  it.each([
    [0, 1],
    [39, 1],
    [40, 2],
    [41, 2],
    [119, 2],
    [120, 3],
    [239, 3],
    [240, 4],
    [399, 4],
    [400, 5],
    [1799, 9],
    [1800, 10],
  ])("maps %i XP to level %i", (xp, level) => {
    expect(levelForXp(xp)).toBe(level);
  });

  it("handles the 39 → 40 → 41 level transition", () => {
    expect(levelForXp(39)).toBe(1);
    expect(levelForXp(40)).toBe(2);
    expect(levelForXp(41)).toBe(2);
  });

  it("supports large XP totals (level 10 at 1800)", () => {
    expect(levelForXp(20 * 9 * 10)).toBe(10);
    expect(levelForXp(2200)).toBe(11);
  });

  it("matches the pacing intent: a first session (~50 XP) lands level 2", () => {
    // 6 correct answers (30 XP) + one daily bonus (20) = 50 XP during
    // the very first sitting — crosses L2's 40 threshold mid-session.
    expect(levelForXp(50)).toBe(2);
    // The answers alone (30 XP) stay level 1; the daily completes it.
    expect(levelForXp(30)).toBe(1);
    expect(levelForXp(35)).toBe(1);
    expect(levelForXp(40)).toBe(2);
  });
});

describe("xpIntoLevel", () => {
  it.each([
    [0, 0],
    [39, 39],
    [40, 0],
    [41, 1],
    [120, 0],
    [1800, 0],
  ])("reports %i XP inside the level as %i", (xp, into) => {
    expect(xpIntoLevel(xp)).toBe(into);
  });
});

describe("xpForNextLevel", () => {
  it.each([
    [0, 40],
    [39, 40],
    [40, 80],
    [400, 200],
    [1800, 400],
  ])("reports the next-level width at %i XP as %i", (xp, width) => {
    expect(xpForNextLevel(xp)).toBe(width);
  });
});

describe("XP helpers agree", () => {
  it("reconstructs xp and next-level width across 0..2000 step 7", () => {
    for (let xp = 0; xp <= 2000; xp += 7) {
      const level = levelForXp(xp);
      expect(xpIntoLevel(xp) + 20 * (level - 1) * level).toBe(xp);
      expect(xpForNextLevel(xp)).toBe(40 * level);
    }
  });
});
