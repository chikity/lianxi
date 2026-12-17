import { describe, expect, it } from "vitest";

import { SEED_ROTATION, syllableCount } from "@/lib/audio-artifact";

describe("syllableCount", () => {
  it("counts whitespace-separated syllables", () => {
    expect(syllableCount("yi1 xia4 r5")).toBe(2);
    expect(syllableCount("ni3 hao3")).toBe(2);
    expect(syllableCount("zhong1 guo2 ren2")).toBe(3);
  });

  it("does not count erhua suffix tokens", () => {
    expect(syllableCount("yi1 kuai4 r5")).toBe(2);
    expect(syllableCount("yi1 dian3 r5")).toBe(2);
    expect(syllableCount("hao3 wan2 r")).toBe(2);
  });

  it("handles one syllable and empty input", () => {
    expect(syllableCount("qu4")).toBe(1);
    expect(syllableCount("")).toBe(0);
  });
});

describe("SEED_ROTATION", () => {
  it("starts at the pinned seed and rotates by 17", () => {
    expect(SEED_ROTATION).toEqual([0, 17, 34, 51, 68]);
  });
});
