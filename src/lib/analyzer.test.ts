import { describe, expect, it } from "vitest";

import t2sArtifactJson from "@/content/t2s-chars.json";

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
  pinyinMarked = simplified === "中国" ? "zhōngguó" : "xuéshēng",
  definitions = [simplified === "中国" ? "China" : "student"],
): AnalyzerWordRow {
  return {
    id,
    simplified,
    pinyinMarked,
    definitions,
    hskLevel,
    mastery,
  };
}

function hanzi(
  id: number,
  char: string,
  mastery: number | null,
  hskMinLevel = 1,
  pinyinMarked = "nǐ",
  meanings = ["you"],
): AnalyzerHanziRow {
  return {
    id,
    char,
    readings: [{ pinyinMarked }],
    meanings,
    hskMinLevel,
    mastery,
  };
}

type T2SArtifact = {
  _meta: { counts: { chars: number; conflicts: number } };
  map: Record<string, string>;
  conflicts: {
    traditional: string;
    chosen: string;
    candidates: { simplified: string; count: number }[];
  }[];
};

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

  it("normalizes traditional input but preserves the original display text", () => {
    const words = [
      word(1, "我", 6, 1, "wǒ", ["I"]),
      word(2, "是", 6, 1, "shì", ["to be"]),
      word(3, "美", 6, 1, "měi", ["beautiful"]),
      word(4, "人", 6, 1, "rén", ["person"]),
    ];
    const chars = [hanzi(10, "国", null, 1, "guó", ["country"])];
    const { segments } = analyzeText(
      "我是美國人",
      words,
      chars,
      new Map([["國", "国"]]),
    );

    expect(
      segments.map((segment) => ({
        text: segment.text,
        kind: segment.kind,
        termId: segment.termId,
      })),
    ).toEqual([
      { text: "我", kind: "word", termId: 1 },
      { text: "是", kind: "word", termId: 2 },
      { text: "美", kind: "word", termId: 3 },
      { text: "國", kind: "char", termId: 10 },
      { text: "人", kind: "word", termId: 4 },
    ]);
    expect(segments[3]).toMatchObject({
      text: "國",
      pinyin: "guó",
      gloss: "country",
    });
    expect(segments.map((segment) => segment.text).join("")).toBe("我是美國人");
  });

  it("handles mixed simplified/traditional input", () => {
    const words = [
      word(1, "我", 6, 1, "wǒ", ["I"]),
      word(5, "爱", 6, 1, "ài", ["love"]),
      word(3, "美", 6, 1, "měi", ["beautiful"]),
    ];
    const chars = [hanzi(10, "国", null, 1, "guó", ["country"])];
    const { segments } = analyzeText(
      "我愛美国",
      words,
      chars,
      new Map([["愛", "爱"]]),
    );

    expect(segments.map((segment) => segment.text)).toEqual([
      "我",
      "愛",
      "美",
      "国",
    ]);
    expect(segments.map((segment) => segment.termId)).toEqual([1, 5, 3, 10]);
    expect(segments.map((segment) => segment.text).join("")).toBe("我愛美国");
  });
});

describe("t2s-chars.json", () => {
  const artifact = t2sArtifactJson as T2SArtifact;

  it("ships map entries and documents every conflict", () => {
    expect(artifact.map["國"]).toBe("国");
    expect(artifact.map["著"]).toBe("着");
    // 覆's identity pairing wins on frequency, so it is not rewritten.
    expect(artifact.map["覆"]).toBeUndefined();

    expect(artifact._meta.counts.chars).toBe(Object.keys(artifact.map).length);
    expect(artifact._meta.counts.conflicts).toBe(artifact.conflicts.length);
    expect(artifact.conflicts.length).toBeGreaterThan(0);
  });

  it("resolves each conflict by highest word-pair frequency", () => {
    for (const conflict of artifact.conflicts) {
      expect(conflict.candidates[0]?.simplified).toBe(conflict.chosen);
      for (let index = 1; index < conflict.candidates.length; index += 1) {
        expect(conflict.candidates[index - 1]?.count).toBeGreaterThanOrEqual(
          conflict.candidates[index]?.count ?? 0,
        );
      }
    }
  });
});
