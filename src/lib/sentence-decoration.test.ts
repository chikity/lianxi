import { describe, expect, it } from "vitest";

import { alignSentenceCharacters } from "@/lib/sentence-decoration";

function align(
  chinese: string,
  pinyinMarked: string,
  charKnown: boolean[],
) {
  return alignSentenceCharacters({ chinese, pinyinMarked, charKnown });
}

describe("alignSentenceCharacters", () => {
  it("returns null when charKnown length does not match the hanzi count", () => {
    expect(align("你好", "nǐ hǎo", [true])).toBeNull();
    expect(align("你好", "nǐ hǎo", [true, false, true])).toBeNull();
    expect(align("你好！", "nǐ hǎo", [true, true])).toBeNull();
  });

  it("returns null when the syllable count does not match the hanzi count", () => {
    expect(align("你好", "nǐ", [true, true])).toBeNull();
    expect(align("你好", "nǐ hǎo ma", [true, true])).toBeNull();
    // Punctuation does not consume a syllable.
    expect(align("你好！", "nǐ hǎo ma", [true, true, true])).toBeNull();
  });

  it("gives punctuation cells no syllable and no pinyin", () => {
    const cells = align("你好！", "nǐ hǎo", [true, false, true]);

    expect(cells).toHaveLength(3);
    expect(cells?.[0]).toEqual({
      character: "你",
      syllable: "nǐ",
      showPinyin: false,
    });
    expect(cells?.[1]).toEqual({
      character: "好",
      syllable: "hǎo",
      showPinyin: true,
    });
    expect(cells?.[2]).toEqual({
      character: "！",
      syllable: null,
      showPinyin: false,
    });
  });

  it("shows pinyin for unknown chars and keeps known chars bare", () => {
    const cells = align("你好", "nǐ hǎo", [false, true]);

    expect(cells?.[0]).toEqual({
      character: "你",
      syllable: "nǐ",
      showPinyin: true,
    });
    expect(cells?.[1]).toEqual({
      character: "好",
      syllable: "hǎo",
      showPinyin: false,
    });
  });

  it("returns null for empty Chinese", () => {
    expect(align("", "", [])).toBeNull();
    expect(align("", "nǐ", [])).toBeNull();
  });

  it("collapses repeated whitespace in the pinyin line", () => {
    const cells = align("你好", "  nǐ   hǎo  ", [true, true]);

    expect(cells?.map((cell) => cell.syllable)).toEqual(["nǐ", "hǎo"]);
  });
});
