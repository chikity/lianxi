import { describe, expect, it } from "vitest";
import {
  gradeHanzi,
  gradePinyin,
  normalizeTypedPinyin,
  pinyinDiff,
  toMarkedPinyin,
  tonesOf,
} from "./pinyin";

describe("tonesOf", () => {
  it("extracts numbered tones", () => {
    expect(tonesOf("ni3 hao3")).toEqual([3, 3]);
    expect(tonesOf("xi1 an1")).toEqual([1, 1]);
    expect(tonesOf("lu:4")).toEqual([4]);
  });

  it("maps 5, 0 and missing tones to neutral 0", () => {
    expect(tonesOf("ma5")).toEqual([0]);
    expect(tonesOf("ma0")).toEqual([0]);
    expect(tonesOf("ma")).toEqual([0]);
    expect(tonesOf("ma5 ma ni3")).toEqual([0, 0, 3]);
  });

  it("handles empty input and extra whitespace", () => {
    expect(tonesOf("")).toEqual([]);
    expect(tonesOf("   ")).toEqual([]);
    expect(tonesOf("  ni3   hao3  ")).toEqual([3, 3]);
  });
});

describe("toMarkedPinyin", () => {
  const cases: ReadonlyArray<readonly [string, string]> = [
    ["ma1", "mā"],
    ["ma2", "má"],
    ["ma3", "mǎ"],
    ["ma4", "mà"],
    ["ma5", "ma"],
    ["ma", "ma"],
    ["ni3", "nǐ"],
    ["hao3", "hǎo"],
    ["gui1", "guī"],
    ["liu4", "liù"],
    ["nv3", "nǚ"],
    ["lu:4", "lǜ"],
    ["zhong1", "zhōng"],
    ["xue2", "xué"],
    ["xue4", "xuè"],
    ["xi1 an1", "xī ān"],
  ];

  it.each(cases)("renders %s as %s", (numbered, marked) => {
    expect(toMarkedPinyin(numbered)).toBe(marked);
  });

  it("marks the last vowel for iu/ui combinations", () => {
    expect(toMarkedPinyin("jiu3")).toBe("jiǔ");
    expect(toMarkedPinyin("shui3")).toBe("shuǐ");
    expect(toMarkedPinyin("hui4")).toBe("huì");
  });

  it("marks o in ou and o/e where present", () => {
    expect(toMarkedPinyin("you3")).toBe("yǒu");
    expect(toMarkedPinyin("wo3")).toBe("wǒ");
    expect(toMarkedPinyin("zhe4")).toBe("zhè");
  });

  it("renders v as ü after n/l and leaves j/q/x/y + u alone", () => {
    expect(toMarkedPinyin("lv4")).toBe("lǜ");
    expect(toMarkedPinyin("nv3")).toBe("nǚ");
    expect(toMarkedPinyin("ju4")).toBe("jù");
    expect(toMarkedPinyin("qu1")).toBe("qū");
    expect(toMarkedPinyin("xu1")).toBe("xū");
    expect(toMarkedPinyin("yu2")).toBe("yú");
  });

  it("renders neutral 0 as unmarked", () => {
    expect(toMarkedPinyin("ma0")).toBe("ma");
  });

  it("joins multi-syllable input with single spaces", () => {
    expect(toMarkedPinyin("ni3 hao3")).toBe("nǐ hǎo");
    expect(toMarkedPinyin("  ni3   hao3 ")).toBe("nǐ hǎo");
    expect(toMarkedPinyin("")).toBe("");
  });
});

describe("normalizeTypedPinyin", () => {
  it("parses tone-marked input", () => {
    expect(normalizeTypedPinyin("nǐ hǎo")).toEqual([
      { syllable: "ni", tone: 3 },
      { syllable: "hao", tone: 3 },
    ]);
    expect(normalizeTypedPinyin("nǚ")).toEqual([{ syllable: "nü", tone: 3 }]);
    expect(normalizeTypedPinyin("lǜ")).toEqual([{ syllable: "lü", tone: 4 }]);
  });

  it("parses numbered input", () => {
    expect(normalizeTypedPinyin("ni3 hao3")).toEqual([
      { syllable: "ni", tone: 3 },
      { syllable: "hao", tone: 3 },
    ]);
  });

  it("splits concatenated numbered syllables", () => {
    expect(normalizeTypedPinyin("ni3hao3")).toEqual([
      { syllable: "ni", tone: 3 },
      { syllable: "hao", tone: 3 },
    ]);
  });

  it("parses toneless input with null tones", () => {
    expect(normalizeTypedPinyin("ni hao")).toEqual([
      { syllable: "ni", tone: null },
      { syllable: "hao", tone: null },
    ]);
  });

  it("is case-insensitive", () => {
    expect(normalizeTypedPinyin("NI3 HAO3")).toEqual([
      { syllable: "ni", tone: 3 },
      { syllable: "hao", tone: 3 },
    ]);
    expect(normalizeTypedPinyin("Nǐ Hǎo")).toEqual([
      { syllable: "ni", tone: 3 },
      { syllable: "hao", tone: 3 },
    ]);
  });

  it("treats hyphens and apostrophes as syllable separators", () => {
    expect(normalizeTypedPinyin("ni3-hao3")).toEqual([
      { syllable: "ni", tone: 3 },
      { syllable: "hao", tone: 3 },
    ]);
    expect(normalizeTypedPinyin("xi1'an1")).toEqual([
      { syllable: "xi", tone: 1 },
      { syllable: "an", tone: 1 },
    ]);
    expect(normalizeTypedPinyin("xi1’an1")).toEqual([
      { syllable: "xi", tone: 1 },
      { syllable: "an", tone: 1 },
    ]);
  });

  it("normalizes v and u: to ü", () => {
    expect(normalizeTypedPinyin("lv4")).toEqual([{ syllable: "lü", tone: 4 }]);
    expect(normalizeTypedPinyin("lu:4")).toEqual([{ syllable: "lü", tone: 4 }]);
    expect(normalizeTypedPinyin("nv3")).toEqual([{ syllable: "nü", tone: 3 }]);
  });

  it("leaves j/q/x/y + u as u", () => {
    expect(normalizeTypedPinyin("ju4")).toEqual([{ syllable: "ju", tone: 4 }]);
    expect(normalizeTypedPinyin("qu1")).toEqual([{ syllable: "qu", tone: 1 }]);
    expect(normalizeTypedPinyin("xu1")).toEqual([{ syllable: "xu", tone: 1 }]);
    expect(normalizeTypedPinyin("yu2")).toEqual([{ syllable: "yu", tone: 2 }]);
  });

  it("keeps explicit neutral tone distinct from missing tone", () => {
    expect(normalizeTypedPinyin("ma5")).toEqual([{ syllable: "ma", tone: 0 }]);
    expect(normalizeTypedPinyin("ma0")).toEqual([{ syllable: "ma", tone: 0 }]);
    expect(normalizeTypedPinyin("ma")).toEqual([{ syllable: "ma", tone: null }]);
  });

  it("returns an empty array for empty input", () => {
    expect(normalizeTypedPinyin("")).toEqual([]);
    expect(normalizeTypedPinyin("   ")).toEqual([]);
  });
});

describe("gradePinyin", () => {
  const expected = "ni3 hao3";

  it("accepts the right tones in any supported input form", () => {
    expect(gradePinyin("nǐ hǎo", expected)).toBe(true);
    expect(gradePinyin("ni3 hao3", expected)).toBe(true);
    expect(gradePinyin("ni3hao3", expected)).toBe(true);
    expect(gradePinyin("NI3 HAO3", expected)).toBe(true);
    expect(gradePinyin("ni3-hao3", expected)).toBe(true);
  });

  it("rejects the wrong tone", () => {
    expect(gradePinyin("ni2 hao3", expected)).toBe(false);
    expect(gradePinyin("ni3 hao4", expected)).toBe(false);
    expect(gradePinyin("nī hǎo", expected)).toBe(false);
  });

  it("rejects a toneless answer for a non-neutral expected syllable", () => {
    expect(gradePinyin("ni hao", expected)).toBe(false);
    expect(gradePinyin("ni3 hao", expected)).toBe(false);
    expect(gradePinyin("ni hao3", expected)).toBe(false);
  });

  it("accepts no tone, 0 or 5 for a neutral expected syllable", () => {
    expect(gradePinyin("ma", "ma5")).toBe(true);
    expect(gradePinyin("ma5", "ma5")).toBe(true);
    expect(gradePinyin("ma0", "ma5")).toBe(true);
    expect(gradePinyin("ma", "ma")).toBe(true);
  });

  it("rejects an explicit tone on a neutral expected syllable", () => {
    expect(gradePinyin("ma4", "ma5")).toBe(false);
    expect(gradePinyin("ma2", "ma5")).toBe(false);
    expect(gradePinyin("ma4", "ma")).toBe(false);
  });

  it("accepts v/u: forms and marked ü", () => {
    expect(gradePinyin("lv4", "lu:4")).toBe(true);
    expect(gradePinyin("lu:4", "lv4")).toBe(true);
    expect(gradePinyin("lü4", "lu:4")).toBe(true);
    expect(gradePinyin("nǚ", "nv3")).toBe(true);
    expect(gradePinyin("nv3", "nu:3")).toBe(true);
  });

  it("rejects wrong syllables at the same tone", () => {
    expect(gradePinyin("ni3", "mi3")).toBe(false);
    expect(gradePinyin("ni3 hao3", "ni3 hao4")).toBe(false);
  });

  it("rejects a length mismatch in either direction", () => {
    expect(gradePinyin("ni3", expected)).toBe(false);
    expect(gradePinyin("ni3 hao3 ma5", expected)).toBe(false);
  });

  it("keeps j/q/x/y + u distinct from ü", () => {
    expect(gradePinyin("ju4", "ju4")).toBe(true);
    expect(gradePinyin("jü4", "ju4")).toBe(false);
  });

  it("accepts neutral tones written with the wrong neutral form only when neutral", () => {
    expect(gradePinyin("ma5", "ma")).toBe(true);
    expect(gradePinyin("ma0", "ma")).toBe(true);
    expect(gradePinyin("ma3", "ma")).toBe(false);
  });
});

describe("erhua audit: 一下儿 (yi1 xia4 r5)", () => {
  const expected = "yi1 xia4 r5";

  it("accepts fully concatenated numbered input", () => {
    expect(gradePinyin("yi1xia4r", expected)).toBe(true);
  });

  it("rejects a leading unnumbered syllable (tone required) but still splits it", () => {
    expect(gradePinyin("yixia4r", expected)).toBe(false);

    // Tokenization must be repaired even though grading fails on the missing
    // yi tone: the digit belongs to xia, not to the whole run.
    const diff = pinyinDiff("yixia4r", expected);
    expect(diff.user).toEqual([
      { syllable: "yi", tone: null },
      { syllable: "xia", tone: 4 },
      { syllable: "r", tone: null },
    ]);
    expect(diff.syllableOk).toEqual([true, true, true]);
    expect(diff.toneOk).toEqual([false, true, true]);
  });

  it("accepts tone-marked input with a bare neutral r", () => {
    expect(gradePinyin("yī xià r", expected)).toBe(true);
  });

  it("accepts fully concatenated tone-marked input (marked-run split fix)", () => {
    expect(gradePinyin("yīxiàr", expected)).toBe(true);

    const diff = pinyinDiff("yīxiàr", expected);
    expect(diff.user).toEqual([
      { syllable: "yi", tone: 1 },
      { syllable: "xia", tone: 4 },
      { syllable: "r", tone: null },
    ]);
    expect(diff.syllableOk).toEqual([true, true, true]);
    expect(diff.toneOk).toEqual([true, true, true]);
  });

  it("rejects er as an erhua substitute", () => {
    expect(gradePinyin("yi1 xia4 er2", expected)).toBe(false);

    const diff = pinyinDiff("yi1 xia4 er2", expected);
    expect(diff.syllableOk).toEqual([true, true, false]);
    expect(diff.toneOk).toEqual([true, true, false]);
    expect(diff.correct).toBe(false);
  });

  it("rejects a fully toneless answer under the strict tones-required rule", () => {
    expect(gradePinyin("yi xia r", expected)).toBe(false);

    const diff = pinyinDiff("yi xia r", expected);
    expect(diff.syllableOk).toEqual([true, true, true]);
    expect(diff.toneOk).toEqual([false, false, true]);
    expect(diff.correct).toBe(false);
  });

  it("keeps the canonical guard forms passing", () => {
    expect(gradePinyin("yi1 xia4 r5", expected)).toBe(true);
    expect(gradePinyin("yi1 xia4 r", expected)).toBe(true);
  });

  it("keeps the existing canonical ni3 hao3 regressions passing", () => {
    expect(gradePinyin("ni3hao3", "ni3 hao3")).toBe(true);
    expect(gradePinyin("nǐ hǎo", "ni3 hao3")).toBe(true);
    expect(gradePinyin("ni hao", "ni3 hao3")).toBe(false);
    expect(gradePinyin("nv3", "nu:3")).toBe(true);
    expect(gradePinyin("lu:4", "lu:4")).toBe(true);
  });
});

describe("pinyinDiff", () => {
  const erhua = "yi1 xia4 r5";

  it("returns aligned user/expected syllables and per-syllable flags", () => {
    expect(pinyinDiff("yi1xia4r", erhua)).toEqual({
      user: [
        { syllable: "yi", tone: 1 },
        { syllable: "xia", tone: 4 },
        { syllable: "r", tone: null },
      ],
      expected: [
        { syllable: "yi", tone: 1 },
        { syllable: "xia", tone: 4 },
        { syllable: "r", tone: 0 },
      ],
      syllableOk: [true, true, true],
      toneOk: [true, true, true],
      correct: true,
    });
  });

  it("flags only the missing yi tone for yixia4r after splitting", () => {
    const diff = pinyinDiff("yixia4r", erhua);
    expect(diff.user).toEqual([
      { syllable: "yi", tone: null },
      { syllable: "xia", tone: 4 },
      { syllable: "r", tone: null },
    ]);
    expect(diff.syllableOk).toEqual([true, true, true]);
    expect(diff.toneOk).toEqual([false, true, true]);
    expect(diff.correct).toBe(false);
  });

  it("flags er2 as both the wrong syllable and the wrong tone", () => {
    const diff = pinyinDiff("yi1 xia4 er2", erhua);
    expect(diff.user[2]).toEqual({ syllable: "er", tone: 2 });
    expect(diff.syllableOk).toEqual([true, true, false]);
    expect(diff.toneOk).toEqual([true, true, false]);
    expect(diff.correct).toBe(false);
  });

  it("reports missing user syllables as false in both arrays", () => {
    expect(pinyinDiff("ni3", "ni3 hao3")).toEqual({
      user: [{ syllable: "ni", tone: 3 }],
      expected: [
        { syllable: "ni", tone: 3 },
        { syllable: "hao", tone: 3 },
      ],
      syllableOk: [true, false],
      toneOk: [true, false],
      correct: false,
    });
  });

  it("ignores extra user syllables in the diff arrays but still fails overall", () => {
    const diff = pinyinDiff("ni3 hao3 ma5", "ni3 hao3");
    expect(diff.user).toEqual([
      { syllable: "ni", tone: 3 },
      { syllable: "hao", tone: 3 },
      { syllable: "ma", tone: 0 },
    ]);
    expect(diff.expected).toEqual([
      { syllable: "ni", tone: 3 },
      { syllable: "hao", tone: 3 },
    ]);
    expect(diff.syllableOk).toEqual([true, true]);
    expect(diff.toneOk).toEqual([true, true]);
    expect(diff.correct).toBe(false);
  });

  it("separates a wrong syllable from a correct tone", () => {
    expect(pinyinDiff("ni3", "mi3")).toEqual({
      user: [{ syllable: "ni", tone: 3 }],
      expected: [{ syllable: "mi", tone: 3 }],
      syllableOk: [false],
      toneOk: [true],
      correct: false,
    });
  });

  it("treats expected neutral as tone 0 and accepts a toneless r", () => {
    const diff = pinyinDiff("ma", "ma5");
    expect(diff.expected).toEqual([{ syllable: "ma", tone: 0 }]);
    expect(diff.toneOk).toEqual([true]);
    expect(diff.correct).toBe(true);
  });

  it("aligns marked concatenated input to the expected syllables", () => {
    const diff = pinyinDiff("nǐhǎo", "ni3 hao3");
    expect(diff.user).toEqual([
      { syllable: "ni", tone: 3 },
      { syllable: "hao", tone: 3 },
    ]);
    expect(diff.correct).toBe(true);
  });

  it("matches gradePinyin exactly across the audit matrix", () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ["yi1xia4r", erhua],
      ["yixia4r", erhua],
      ["yī xià r", erhua],
      ["yīxiàr", erhua],
      ["yi1 xia4 er2", erhua],
      ["yi xia r", erhua],
      ["yi1 xia4 r5", erhua],
      ["yi1 xia4 r", erhua],
      ["ni3hao3", "ni3 hao3"],
      ["nǐ hǎo", "ni3 hao3"],
      ["ni hao", "ni3 hao3"],
      ["nv3", "nu:3"],
      ["lu:4", "lu:4"],
    ];

    for (const [input, expected] of cases) {
      expect(pinyinDiff(input, expected).correct).toBe(
        gradePinyin(input, expected),
      );
    }
  });
});

describe("gradeHanzi", () => {
  it("trims surrounding whitespace before comparing", () => {
    expect(gradeHanzi("  你好 ", "你好")).toBe(true);
    expect(gradeHanzi("你好", " 你好 ")).toBe(true);
    expect(gradeHanzi("\n你好\t", "你好")).toBe(true);
  });

  it("requires exact string equality otherwise", () => {
    expect(gradeHanzi("你好", "您好")).toBe(false);
    expect(gradeHanzi("你 好", "你好")).toBe(false);
    expect(gradeHanzi("", "你好")).toBe(false);
  });
});
