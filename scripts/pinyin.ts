/**
 * Pipeline-local pinyin helpers.
 *
 * Deliberately self-contained: the app's SRS lane owns src/lib/srs, so this
 * module must not import from there. Input is CC-CEDICT style numbered pinyin,
 * e.g. "ni3 hao3", "nu:3", "yi1 dian3 er5".
 */

export type MarkedSyllable = {
  /** syllable with tone marks, e.g. "nǐ" */
  marked: string;
  /** citation tone, neutral = 0 */
  tone: number;
};

/** Tone-marked forms indexed by tone (0 neutral, 1–4). */
const TONE_MARKS: Record<string, readonly [string, string, string, string, string]> = {
  a: ["a", "ā", "á", "ǎ", "à"],
  o: ["o", "ō", "ó", "ǒ", "ò"],
  e: ["e", "ē", "é", "ě", "è"],
  i: ["i", "ī", "í", "ǐ", "ì"],
  u: ["u", "ū", "ú", "ǔ", "ù"],
  "ü": ["ü", "ǖ", "ǘ", "ǚ", "ǜ"],
};

const VOWELS = "aeiouü";

/** "u:" → "ü"; "v" after n/l → "ü". */
function normalizeUmlaut(syllable: string): string {
  return syllable
    .replace(/u:/g, "ü")
    .replace(/([nl])v/g, "$1ü")
    .replace(/([nl])V/g, "$1ü");
}

/** Split a numbered tone off the end of a syllable. Neutral = 0. */
function splitTone(raw: string): { base: string; tone: number } {
  const m = /^(.*?)([1-5])$/.exec(raw);
  if (!m) return { base: raw, tone: 0 };
  const digit = Number(m[2]);
  return { base: m[1], tone: digit === 5 ? 0 : digit };
}

/** Place the tone mark on one syllable. */
function markSyllable(raw: string): MarkedSyllable {
  const { base, tone } = splitTone(raw);
  const lower = normalizeUmlaut(base.toLowerCase());

  if (tone === 0) {
    return { marked: lower, tone: 0 };
  }

  // Mark on 'a' if present; else 'o'/'e'; else the last vowel.
  // (The last-vowel rule already puts the mark on "u" in "iu" and "i" in "ui".)
  let idx = -1;
  if (lower.includes("a")) {
    idx = lower.indexOf("a");
  } else if (lower.includes("o")) {
    idx = lower.indexOf("o");
  } else if (lower.includes("e")) {
    idx = lower.indexOf("e");
  } else {
    for (let i = lower.length - 1; i >= 0; i -= 1) {
      if (VOWELS.includes(lower[i])) {
        idx = i;
        break;
      }
    }
  }

  if (idx === -1) {
    // Interjections / erhua with no vowel (e.g. "r5", "hm5", "ng2").
    return { marked: lower, tone };
  }

  const vowel = lower[idx];
  const markedVowel = TONE_MARKS[vowel][tone];
  return {
    marked: lower.slice(0, idx) + markedVowel + lower.slice(idx + 1),
    tone,
  };
}

/** Split CC-CEDICT pinyin ("ni3 hao3") into syllables. */
function syllables(pinyinNum: string): string[] {
  return pinyinNum.trim().split(/\s+/).filter((s) => s.length > 0);
}

/** "ni3 hao3" → "nǐ hǎo" */
export function toMarkedPinyin(pinyinNum: string): string {
  return syllables(pinyinNum)
    .map((s) => markSyllable(s).marked)
    .join(" ");
}

/** "ni3 hao3" / "ni3 hao5" → [3, 3] / [3, 0] */
export function tonesOf(pinyinNum: string): number[] {
  return syllables(pinyinNum).map((s) => markSyllable(s).tone);
}
