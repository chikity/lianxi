import { describe, expect, it } from "vitest";

import {
  analyzeText,
  type AnalyzerHanziRow,
  type AnalyzerWordRow,
} from "./analyzer";

function word(
  id: number,
  simplified: string,
  mastery: number | null,
  hskLevel = 1,
): AnalyzerWordRow {
  return {
    id,
    simplified,
    pinyinMarked: simplified === "中国" ? "zhōngguó" : "xuéshēng",
    definitions: [simplified === "中国" ? "China" : "student"],
    hskLevel,
    mastery,
  };
}

function hanzi(
  id: number,
  char: string,
  mastery: number | null,
  hskMinLevel = 1,
): AnalyzerHanziRow {
  return {
    id,
    char,
    readings: [{ pinyinMarked: "nǐ" }],
    meanings: ["you"],
    hskMinLevel,
    mastery,
  };
}

describe("analyzeText", () => {
  it("segments known words and unresolved runs per character", () => {
    const { segments, stats } = analyzeText(
      "中国龘",
      [word(1, "中国", 6)],
      [],
    );

    expect(segments).toEqual([
      {
        text: "中国",
        termId: 1,
        kind: "word",
        pinyin: "zhōngguó",
        gloss: "China",
        hskLevel: 1,
        mastery: 6,
      },
      {
        text: "龘",
        termId: null,
        kind: "unknown",
        pinyin: "",
        gloss: "",
        hskLevel: null,
        mastery: null,
      },
    ]);
    expect(stats).toEqual({
      chars: 3,
      words: 1,
      uniqueUnknown: 0,
      knownPercent: 67,
      byLevel: [{ level: 1, total: 1, known: 1 }],
    });
  });

  it("falls back to hanzi characters for unknown runs", () => {
    const { segments } = analyzeText("你", [], [hanzi(2, "你", null)]);

    expect(segments).toEqual([
      {
        text: "你",
        termId: 2,
        kind: "char",
        pinyin: "nǐ",
        gloss: "you",
        hskLevel: 1,
        mastery: null,
      },
    ]);
  });

  it("computes stats over words and coverage", () => {
    const { stats } = analyzeText(
      "中国学生",
      [word(1, "中国", 6), word(2, "学生", null)],
      [],
    );

    expect(stats).toEqual({
      chars: 4,
      words: 2,
      uniqueUnknown: 1,
      knownPercent: 50,
      byLevel: [{ level: 1, total: 2, known: 1 }],
    });
  });

  it("treats level 0 as not yet known", () => {
    const { stats } = analyzeText("中国", [word(1, "中国", 0)], []);
    expect(stats.knownPercent).toBe(0);
  });

  it("excludes punctuation from coverage", () => {
    const { stats } = analyzeText("中国。", [word(1, "中国", 6)], []);
    expect(stats.chars).toBe(3);
    expect(stats.knownPercent).toBe(100);
  });

  it("counts a repeated unknown word once", () => {
    const { stats } = analyzeText(
      "学生学生",
      [word(2, "学生", null)],
      [],
    );
    expect(stats.words).toBe(2);
    expect(stats.uniqueUnknown).toBe(1);
  });

  it("returns empty analysis for empty input", () => {
    expect(analyzeText("", [word(1, "中国", 6)], [])).toEqual({
      segments: [],
      stats: {
        chars: 0,
        words: 0,
        uniqueUnknown: 0,
        knownPercent: 0,
        byLevel: [],
      },
    });
  });
});
