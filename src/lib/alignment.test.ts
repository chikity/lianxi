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
      { start: 0, length: 1 },
      { start: 1, length: 1 },
      { start: 2, length: 1 },
      null,
    ]);
  });

  it("aligns 你好吗？/How are you?", () => {
    const tokens = [
      token("你", "you (informal, as opposed to courteous 您[nin2])"),
      token("好", "good; appropriate; proper"),
      token("吗", "(sentence-final particle) used in questions"),
    ];

    expect(alignTokensToTranslation(tokens, "How are you?")).toEqual([
      { start: 2, length: 1 },
      null,
      null,
    ]);
  });

  it("aligns 老师，您好！/Hello, teacher!", () => {
    const tokens = [
      token("老师", "teacher"),
      token("您", "you (courteous, as opposed to informal 你[ni3])"),
      token("好", "good; appropriate; proper"),
    ];

    expect(alignTokensToTranslation(tokens, "Hello, teacher!")).toEqual([
      { start: 1, length: 1 },
      null,
      null,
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
      null,
      null,
      null,
      null,
    ]);
  });

  it("picks a later synonym from multi-gloss tokens", () => {
    const tokens = [
      token("我", "I; me; my"),
      token("看", "to see; to look at; to watch; to read"),
      token("电视", "television; TV"),
    ];

    expect(alignTokensToTranslation(tokens, "I watch TV.")).toEqual([
      { start: 0, length: 1 },
      { start: 1, length: 1 },
      { start: 2, length: 1 },
    ]);
  });

  it("uses the irregular function-word map", () => {
    const tokens = [
      token("我", "I; me; my"),
      token("不", "not"),
      token("很", "very"),
      token("好", "good; appropriate; proper"),
    ];

    expect(alignTokensToTranslation(tokens, "I am not very good.")).toEqual([
      { start: 0, length: 1 },
      { start: 2, length: 1 },
      { start: 3, length: 1 },
      { start: 4, length: 1 },
    ]);
  });

  it("prefers English words not used by an earlier token", () => {
    const tokens = [token("A", "to"), token("B", "to")];

    expect(alignTokensToTranslation(tokens, "to go to")).toEqual([
      { start: 0, length: 1 },
      { start: 2, length: 1 },
    ]);
  });

  it("returns all nulls for an empty translation", () => {
    const tokens = [token("我", "I; me; my"), token("你", "you")];

    expect(alignTokensToTranslation(tokens, "   ")).toEqual([null, null]);
  });

  it("returns [] for an empty token list", () => {
    expect(alignTokensToTranslation([], "I am Chinese.")).toEqual([]);
  });

  it("matches multi-word gloss 哥哥 as a consecutive span (older brother)", () => {
    const tokens = [token("哥哥", "older brother")];

    // I(0) have(1) an(2) older(3) brother(4)
    expect(
      alignTokensToTranslation(tokens, "I have an older brother."),
    ).toEqual([{ start: 3, length: 2 }]);
  });

  it("matches multi-word gloss 妹妹 as a consecutive span (younger sister)", () => {
    const tokens = [token("妹妹", "younger sister")];

    // She(0) is(1) my(2) younger(3) sister(4)
    expect(
      alignTokensToTranslation(tokens, "She is my younger sister."),
    ).toEqual([{ start: 3, length: 2 }]);
  });

  it("matches a four-word to-go-to-school phrase span", () => {
    const tokens = [token("上学", "to go to school")];

    // I(0) want(1) to(2) go(3) to(4) school(5)
    expect(
      alignTokensToTranslation(tokens, "I want to go to school."),
    ).toEqual([{ start: 2, length: 4 }]);
  });
});
