import { describe, expect, it } from "vitest";

import {
  levelForXp,
  xpForNextLevel,
  xpIntoLevel,
} from "@/lib/xp";

describe("levelForXp", () => {
  it.each([
    [0, 1],
    [99, 1],
    [100, 2],
    [101, 2],
    [299, 2],
    [300, 3],
    [599, 3],
    [600, 4],
    [999, 4],
    [1000, 5],
    [4499, 9],
    [4500, 10],
  ])("maps %i XP to level %i", (xp, level) => {
    expect(levelForXp(xp)).toBe(level);
  });

  it("handles the 99 → 100 → 101 level transition", () => {
    expect(levelForXp(99)).toBe(1);
    expect(levelForXp(100)).toBe(2);
    expect(levelForXp(101)).toBe(2);
  });

  it("supports large XP totals (level 10 at 4500)", () => {
    expect(levelForXp(50 * 9 * 10)).toBe(10);
    expect(levelForXp(5500)).toBe(11);
  });
});

describe("xpIntoLevel", () => {
  it.each([
    [0, 0],
    [99, 99],
    [100, 0],
    [101, 1],
    [300, 0],
    [4500, 0],
  ])("reports %i XP inside the level as %i", (xp, into) => {
    expect(xpIntoLevel(xp)).toBe(into);
  });
});

describe("xpForNextLevel", () => {
  it.each([
    [0, 100],
    [99, 100],
    [100, 200],
    [1000, 500],
    [4500, 1000],
  ])("reports the next-level width at %i XP as %i", (xp, width) => {
    expect(xpForNextLevel(xp)).toBe(width);
  });
});

describe("XP helpers agree", () => {
  it("reconstructs xp and next-level width across 0..2000 step 7", () => {
    for (let xp = 0; xp <= 2000; xp += 7) {
      const level = levelForXp(xp);
      expect(xpIntoLevel(xp) + 50 * (level - 1) * level).toBe(xp);
      expect(xpForNextLevel(xp)).toBe(100 * level);
    }
  });
});
