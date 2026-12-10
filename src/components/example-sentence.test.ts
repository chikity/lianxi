import { describe, expect, it } from "vitest";

import type { SentenceView } from "@/components/api-types";
import { buildMatchDecoration } from "@/lib/sentence-decoration";

type Token = { word: string; pinyin: string; gloss: string };

function makeSentence(
  chinese: string,
  tokens: Token[],
  alignment: SentenceView["alignment"],
): SentenceView {
  return {
    id: "test",
    chinese,
    traditional: chinese,
    pinyinMarked: "",
    translationEn: "x",
    hskLevel: 1,
    charKnown: Array.from(chinese).map(() => true),
    tokens,
    alignment,
  } as unknown as SentenceView;
}

describe("buildMatchDecoration", () => {
  it("decorates matched pairs on both sides", () => {
    const sentence = makeSentence("我是", [
      { word: "我", pinyin: "wǒ", gloss: "I" },
      { word: "是", pinyin: "shì", gloss: "am" },
    ], [{ start: 0, length: 1 }, { start: 1, length: 1 }]);
    const decoration = buildMatchDecoration(sentence, ["I", "am"]);

    expect(decoration).not.toBeNull();
    expect(decoration?.english).toHaveLength(2);
    expect(decoration?.chinese.get(0)).toBeDefined();
    expect(decoration?.chinese.get(1)).toBeDefined();
  });

  it("drops only the conflicting pair, keeping every other wash", () => {
    // Token 1 claims English word 0 ("on"); token 2 wants the same word.
    const sentence = makeSentence("在再", [
      { word: "在", pinyin: "zài", gloss: "on" },
      { word: "再", pinyin: "zài", gloss: "on" },
    ], [{ start: 0, length: 1 }, { start: 0, length: 1 }]);
    const decoration = buildMatchDecoration(sentence, ["on", "again"]);

    // First pair survives; the conflicting second pair is skipped.
    expect(decoration).not.toBeNull();
    expect(decoration?.english).toHaveLength(1);
    expect(decoration?.english[0]).toMatchObject({ start: 0, end: 1 });
  });

  it("renders no decoration when nothing aligns", () => {
    const sentence = makeSentence("的呢", [
      { word: "的", pinyin: "de", gloss: "" },
      { word: "呢", pinyin: "ne", gloss: "" },
    ], [null, null]);
    expect(buildMatchDecoration(sentence, ["Particles"])).toBeNull();
  });
});
