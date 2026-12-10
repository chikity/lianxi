import { describe, expect, it } from "vitest";

import { alignTokensToTranslation, type AlignmentToken } from "./alignment";

function token(word: string, gloss: string): AlignmentToken {
  return { word, gloss };
}

describe("alignTokensToTranslation", () => {
  it("aligns 我是中国人。/I am Chinese. (是 via irregular, 人 unmatched)", () => {
    const tokens = [
      token("我", "I; me; my"),
      token("是", "to be (followed by substantives only); correct; right; true"),
      token("中国", "China"),
      token("人", "person; people"),
    ];

    expect(alignTokensToTranslation(tokens, "I am Chinese.")).toEqual([
      0, 1, 2, null,
    ]);
  });

  it("aligns 你好吗？/How are you?", () => {
    const tokens = [
      token("你", "you (informal, as opposed to courteous 您[nin2])"),
      token("好", "good; appropriate; proper"),
      token("吗", "(sentence-final particle) used in questions"),
    ];

    expect(alignTokensToTranslation(tokens, "How are you?")).toEqual([
      2, null, null,
    ]);
  });

  it("aligns 老师，您好！/Hello, teacher!", () => {
    const tokens = [
      token("老师", "teacher"),
      token("您", "you (courteous, as opposed to informal 你[ni3])"),
      token("好", "good; appropriate; proper"),
    ];

    expect(alignTokensToTranslation(tokens, "Hello, teacher!")).toEqual([
      1, null, null,
    ]);
  });

  it("leaves particles unmatched", () => {
    const tokens = [
      token("的", "possessive particle"),
      token("了", "completed action marker"),
      token("呢", "sentence-final particle"),
      token("吧", "modal particle"),
    ];

    expect(alignTokensToTranslation(tokens, "The book is mine.")).toEqual([
      null, null, null, null,
    ]);
  });

  it("picks a later synonym from multi-gloss tokens", () => {
    const tokens = [
      token("我", "I; me; my"),
      token("看", "to see; to look at; to watch; to read"),
      token("电视", "television; TV"),
    ];

    expect(alignTokensToTranslation(tokens, "I watch TV.")).toEqual([0, 1, 2]);
  });

  it("uses the irregular function-word map", () => {
    const tokens = [
      token("我", "I; me; my"),
      token("不", "not"),
      token("很", "very"),
      token("好", "good; appropriate; proper"),
    ];

    expect(alignTokensToTranslation(tokens, "I am not very good.")).toEqual([
      0, 2, 3, 4,
    ]);
  });

  it("prefers English words not used by an earlier token", () => {
    const tokens = [token("A", "to"), token("B", "to")];

    expect(alignTokensToTranslation(tokens, "to go to")).toEqual([0, 2]);
  });

  it("returns all nulls for an empty translation", () => {
    const tokens = [token("我", "I; me; my"), token("你", "you")];

    expect(alignTokensToTranslation(tokens, "   ")).toEqual([null, null]);
  });

  it("returns [] for an empty token list", () => {
    expect(alignTokensToTranslation([], "I am Chinese.")).toEqual([]);
  });
});
