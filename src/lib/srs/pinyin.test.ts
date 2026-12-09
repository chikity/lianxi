import { describe, expect, it } from "vitest";
import {
  gradeHanzi,
  gradePinyin,
  normalizeTypedPinyin,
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
