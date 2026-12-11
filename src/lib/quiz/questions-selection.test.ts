import { describe, expect, it } from "vitest";

import {
  pickDistractorTexts,
  selectNewTermVector,
  type DistractorCandidate,
} from "@/lib/quiz/questions";

function candidate(text: string, first: string | null): DistractorCandidate {
  return { text, first };
}

describe("selectNewTermVector", () => {
  const vectors = [
    "hanzi→pinyin",
    "hanzi→meaning",
    "meaning→hanzi",
  ] as const;

  it("returns the same vector for the same seed and queue index", () => {
    const first = Array.from({ length: 24 }, (_, index) =>
      selectNewTermVector(vectors, 987_654_321, index),
    );
    const second = Array.from({ length: 24 }, (_, index) =>
      selectNewTermVector(vectors, 987_654_321, index),
    );

    expect(second).toEqual(first);
    for (const vector of first) {
      expect(vectors).toContain(vector);
    }
  });

  it("mixes vectors across indices and changes with the seed", () => {
    const first = Array.from({ length: 24 }, (_, index) =>
      selectNewTermVector(vectors, 42, index),
    );
    const otherSeed = Array.from({ length: 24 }, (_, index) =>
      selectNewTermVector(vectors, 43, index),
    );

    expect(new Set(first).size).toBeGreaterThan(1);
    expect(otherSeed).not.toEqual(first);
  });

  it("returns null for an empty vector list", () => {
    expect(selectNewTermVector([], 42, 0)).toBeNull();
  });

  it("honours a single-vector schedule", () => {
    expect(selectNewTermVector(["tones"], 42, 7)).toBe("tones");
  });
});

describe("pickDistractorTexts", () => {
  it("prefers first-syllable-SHARED candidates within the same-shape pool", () => {
    const preferred = [
      candidate("yī qiè", "yi"),
      candidate("yī yàng", "yi"),
      candidate("yī biān", "yi"),
      candidate("mǎi", "mai"),
      candidate("hǎo", "hao"),
    ];

    const picked = pickDistractorTexts("yī gòng", "yi", preferred, []);
    expect(picked).toHaveLength(3);

    // Every distractor shares the answer's first syllable — knowing 一
    // alone cannot disambiguate; the question tests 共 (gòng).
    const firstByText = new Map(
      preferred.map((item) => [item.text, item.first]),
    );
    for (const text of picked ?? []) {
      expect(firstByText.get(text)).toBe("yi");
      expect(text).not.toBe("yī gòng");
    }
  });

  it("falls back to distinct-first candidates when shared candidates are starved", () => {
    const preferred = [
      candidate("hǎo", "hao"),
      candidate("yī", "yi"),
      candidate("yí", "yi"),
    ];
    const fallback = [candidate("shū", "shu")];

    const picked = pickDistractorTexts("yī gòng", "yi", preferred, fallback);
    expect(picked).toHaveLength(3);
    expect(picked).toEqual(expect.arrayContaining(["hǎo", "yī", "yí"]));
    expect(picked).not.toContain("shū");
  });

  it("uses the fallback pool only after the preferred pool is exhausted", () => {
    const preferred = [candidate("yī", "yi"), candidate("hǎo", "hao")];
    const fallback = [
      candidate("shū", "shu"),
      candidate("mǎi", "mai"),
      candidate("niú", "niu"),
    ];

    const picked = pickDistractorTexts("yī gòng", "yi", preferred, fallback);
    expect(picked).toHaveLength(3);
    expect(picked).toContain("hǎo");
    expect(picked).toContain("yī");
    expect(picked?.some((text) => ["shū", "mǎi", "niú"].includes(text))).toBe(
      true,
    );
  });

  it("prefers a shared first tone for tone-sequence options", () => {
    const preferred = [
      candidate("1 · 3", "1"),
      candidate("2 · 4", "2"),
      candidate("3 · 1", "3"),
      candidate("4 · 2", "4"),
    ];

    const picked = pickDistractorTexts("1 · 2", "1", preferred, []);
    expect(picked).toHaveLength(3);
    expect(picked).toContain("1 · 3");
  });

  it("returns null when three distinct distractors cannot be sourced", () => {
    expect(
      pickDistractorTexts("yī gòng", "yi", [candidate("yī gòng", "yi")], []),
    ).toBeNull();
    expect(pickDistractorTexts("yī gòng", "yi", [], [])).toBeNull();
  });
});
