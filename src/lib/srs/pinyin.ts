/**
 * Pinyin utilities: tone extraction, tone-mark rendering, typed-answer
 * normalization and grading. Pure Unicode string handling, no dependencies.
 */

/** Tone-marked vowel tables, indexed by tone − 1. */
const TONE_MARKED_VOWELS: Readonly<Record<string, readonly string[]>> = {
  a: ["ā", "á", "ǎ", "à"],
  o: ["ō", "ó", "ǒ", "ò"],
  e: ["ē", "é", "ě", "è"],
  i: ["ī", "í", "ǐ", "ì"],
  u: ["ū", "ú", "ǔ", "ù"],
  ü: ["ǖ", "ǘ", "ǚ", "ǜ"],
};

/** Reverse lookup: accented vowel → (plain vowel, tone). */
const ACCENTED_VOWELS: ReadonlyMap<string, { base: string; tone: number }> =
  (() => {
    const map = new Map<string, { base: string; tone: number }>();
    for (const [base, marks] of Object.entries(TONE_MARKED_VOWELS)) {
      marks.forEach((mark, index) => {
        map.set(mark, { base, tone: index + 1 });
      });
    }
    return map;
  })();

const SYLLABLE_SEPARATORS: ReadonlySet<string> = new Set([
  " ",
  "\t",
  "\n",
  "\r",
  "-",
  "‑",
  "'",
  "’",
  "‘",
]);

function isAsciiDigit(char: string): boolean {
  return char >= "0" && char <= "9";
}

function digitToTone(char: string): number {
  const digit = Number(char);
  // 0 and 5 both mean neutral; 1–4 are the real tones.
  return digit === 0 || digit === 5 ? 0 : digit;
}

/** Normalize CEDICT spelling and common keyboard input to plain base pinyin. */
function normalizeBase(base: string): string {
  return base.replace(/u:/g, "ü").replace(/v/g, "ü");
}

/** Add a tone mark to one already-normalized syllable. */
function markSyllable(base: string, tone: number): string {
  let index = base.indexOf("a");
  if (index === -1) {
    index = base.indexOf("o");
    if (index === -1) index = base.indexOf("e");
  }
  if (index === -1) {
    // No a/o/e: mark the last vowel. This also covers iu→u and ui→i.
    for (let i = base.length - 1; i >= 0; i--) {
      if (base.charAt(i) in TONE_MARKED_VOWELS) {
        index = i;
        break;
      }
    }
  }
  if (index === -1) return base;

  const vowel = base.charAt(index);
  const marks = TONE_MARKED_VOWELS[vowel];
  const marked = marks?.[tone - 1];
  if (marked === undefined) return base;

  return base.slice(0, index) + marked + base.slice(index + 1);
}

/**
 * Extract the citation tone of every whitespace-separated syllable.
 * Missing tones and "5" (also "0") are neutral → 0.
 */
export function tonesOf(pinyinNum: string): number[] {
  return pinyinNum
    .trim()
    .split(/\s+/)
    .filter((syllable) => syllable.length > 0)
    .map((syllable) => {
      const last = syllable.charAt(syllable.length - 1);
      return isAsciiDigit(last) ? digitToTone(last) : 0;
    });
}

/**
 * Render numbered pinyin with tone marks.
 *
 * "ni3 hao3" → "nǐ hǎo". Neutral syllables (0/5 or no digit) are unmarked.
 * "u:" and "v" render as "ü" ("lu:4" → "lǜ", "nv3" → "nǚ").
 */
export function toMarkedPinyin(pinyinNum: string): string {
  return pinyinNum
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0)
    .map((token) => {
      let base = token.normalize("NFC").toLowerCase();
      let tone = 0;

      const last = base.charAt(base.length - 1);
      if (isAsciiDigit(last)) {
        tone = digitToTone(last);
        base = base.slice(0, -1);
      }

      base = normalizeBase(base);
      return tone >= 1 && tone <= 4 ? markSyllable(base, tone) : base;
    })
    .join(" ");
}

/**
 * Parse user pinyin into syllables + tones.
 *
 * Accepts tone-marked ("nǐ hǎo"), numbered ("ni3 hao3"), numbered without
 * spaces ("ni3hao3") and toneless ("ni hao" → tone null). Spaces, hyphens and
 * apostrophes separate syllables; a digit always terminates a syllable.
 * Case-insensitive. "v" and "u:" normalize to "ü"; j/q/x/y + "u" stays "u".
 */
export function normalizeTypedPinyin(
  input: string,
): { syllable: string; tone: number | null }[] {
  const text = input.normalize("NFC").toLowerCase();
  const result: { syllable: string; tone: number | null }[] = [];

  let letters = "";
  let tone: number | null = null;

  const flush = (): void => {
    if (letters.length > 0) {
      result.push({ syllable: letters, tone });
    }
    letters = "";
    tone = null;
  };

  for (let i = 0; i < text.length; i++) {
    const char = text.charAt(i);

    if (SYLLABLE_SEPARATORS.has(char)) {
      flush();
      continue;
    }

    if (isAsciiDigit(char)) {
      if (letters.length > 0) {
        tone = digitToTone(char);
        flush();
      }
      continue;
    }

    if (char === "u" && text.charAt(i + 1) === ":") {
      letters += "ü";
      i++;
      continue;
    }

    if (char === "v" || char === "ü") {
      letters += "ü";
      continue;
    }

    const accented = ACCENTED_VOWELS.get(char);
    if (accented !== undefined) {
      letters += accented.base;
      tone = accented.tone;
      continue;
    }

    if (char >= "a" && char <= "z") {
      letters += char;
    }
    // Other punctuation is ignored.
  }

  flush();
  return result;
}

/**
 * Grade a typed pinyin answer against CEDICT numbered pinyin.
 *
 * Every syllable must match and tones must match exactly. A neutral expected
 * syllable accepts no tone or an explicit 0/5; a non-neutral expected syllable
 * rejects a toneless answer. Length mismatch fails.
 */
export function gradePinyin(userInput: string, expectedPinyinNum: string): boolean {
  const expected = normalizeTypedPinyin(expectedPinyinNum);
  const actual = normalizeTypedPinyin(userInput);

  if (actual.length !== expected.length) return false;

  for (let i = 0; i < expected.length; i++) {
    const expectedSyllable = expected[i];
    const actualSyllable = actual[i];
    if (expectedSyllable === undefined || actualSyllable === undefined) {
      return false;
    }

    if (actualSyllable.syllable !== expectedSyllable.syllable) return false;

    const expectedTone = expectedSyllable.tone ?? 0;
    if (expectedTone === 0) {
      if (actualSyllable.tone !== null && actualSyllable.tone !== 0) {
        return false;
      }
    } else if (actualSyllable.tone !== expectedTone) {
      return false;
    }
  }

  return true;
}

/** Grade a hanzi answer: trim, then exact string equality. */
export function gradeHanzi(input: string, expected: string): boolean {
  return input.trim() === expected.trim();
}
