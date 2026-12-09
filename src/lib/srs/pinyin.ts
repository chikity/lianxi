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

interface RawToneEvent {
  /** Index in the chunk's normalized base string. */
  index: number;
  tone: number;
}

interface RawChunk {
  /** Letters with tone marks stripped / v / u: normalized to ü. */
  base: string;
  accents: RawToneEvent[];
  /** Tone from a trailing digit, or null when the chunk had no digit. */
  digitTone: number | null;
}

type NormalizedSyllable = { syllable: string; tone: number | null };
type ExpectedSyllable = { syllable: string; tone: number };

/**
 * Scan input into raw chunks. Separators and digits terminate a chunk; we keep
 * accent positions so a later expected-aware pass can split concatenated runs
 * and still attribute each tone mark to the correct syllable.
 */
function parseInputChunks(input: string): RawChunk[] {
  const text = input.normalize("NFC").toLowerCase();
  const chunks: RawChunk[] = [];

  let letters = "";
  let accents: RawToneEvent[] = [];
  let digitTone: number | null = null;

  const flush = (): void => {
    if (letters.length > 0) {
      chunks.push({ base: letters, accents, digitTone });
    }
    letters = "";
    accents = [];
    digitTone = null;
  };

  for (let i = 0; i < text.length; i++) {
    const char = text.charAt(i);

    if (SYLLABLE_SEPARATORS.has(char)) {
      flush();
      continue;
    }

    if (isAsciiDigit(char)) {
      if (letters.length > 0) {
        digitTone = digitToTone(char);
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
      accents.push({ index: letters.length - 1, tone: accented.tone });
      continue;
    }

    if (char >= "a" && char <= "z") {
      letters += char;
    }
    // Other punctuation is ignored.
  }

  flush();
  return chunks;
}

function chunkToSyllable(chunk: RawChunk): NormalizedSyllable {
  const lastAccent = chunk.accents[chunk.accents.length - 1];
  return {
    syllable: chunk.base,
    // A trailing digit overrides tone marks, matching numbered-input rules.
    tone: chunk.digitTone ?? lastAccent?.tone ?? null,
  };
}

function chunksToSyllables(chunks: readonly RawChunk[]): NormalizedSyllable[] {
  return chunks.map(chunkToSyllable);
}

/**
 * Parse user pinyin into syllables + tones.
 *
 * Accepts tone-marked ("nǐ hǎo"), numbered ("ni3 hao3"), numbered without
 * spaces ("ni3hao3") and toneless ("ni hao" → tone null). Spaces, hyphens and
 * apostrophes separate syllables; a digit always terminates a syllable.
 * Case-insensitive. "v" and "u:" normalize to "ü"; j/q/x/y + "u" stays "u".
 *
 * This generic form cannot split fully unseparated runs without knowing the
 * intended syllables ("yixia" is ambiguous). Grading uses the expected pinyin
 * as a template for that case; see `alignToExpected`.
 */
export function normalizeTypedPinyin(
  input: string,
): { syllable: string; tone: number | null }[] {
  return chunksToSyllables(parseInputChunks(input));
}

function parseExpected(expectedPinyinNum: string): ExpectedSyllable[] {
  return chunksToSyllables(parseInputChunks(expectedPinyinNum)).map(
    (syllable) => ({
      syllable: syllable.syllable,
      tone: syllable.tone ?? 0,
    }),
  );
}

interface ChunkPiece {
  base: string;
  start: number;
  end: number;
}

/**
 * Split one chunk into two or more expected syllables when the chunk is an
 * exact concatenation of those bases from `startIndex`.
 *
 * A digit applies to the last syllable of the chunk (as written), while tone
 * marks apply to the syllable whose character range contains the mark.
 * Returns null when the chunk is not a clean multi-syllable concatenation.
 */
function trySplitChunk(
  chunk: RawChunk,
  expectedBases: readonly string[],
  startIndex: number,
): NormalizedSyllable[] | null {
  if (startIndex >= expectedBases.length) return null;

  const pieces: ChunkPiece[] = [];
  let cursor = 0;
  let expectedIndex = startIndex;

  while (cursor < chunk.base.length && expectedIndex < expectedBases.length) {
    const expectedBase = expectedBases[expectedIndex];
    if (
      expectedBase === undefined ||
      expectedBase.length === 0 ||
      !chunk.base.startsWith(expectedBase, cursor)
    ) {
      return null;
    }
    pieces.push({
      base: expectedBase,
      start: cursor,
      end: cursor + expectedBase.length,
    });
    cursor += expectedBase.length;
    expectedIndex++;
  }

  if (pieces.length < 2 || cursor !== chunk.base.length) return null;

  return pieces.map((piece, index) => {
    const isLast = index === pieces.length - 1;
    let tone: number | null = null;

    for (let a = chunk.accents.length - 1; a >= 0; a--) {
      const accent = chunk.accents[a];
      if (
        accent !== undefined &&
        accent.index >= piece.start &&
        accent.index < piece.end
      ) {
        tone = accent.tone;
        break;
      }
    }

    if (isLast && chunk.digitTone !== null) tone = chunk.digitTone;
    return { syllable: piece.base, tone };
  });
}

/**
 * Normalize the user's answer while using the expected syllables as a
 * segmentation template. This repairs fully concatenated input such as
 * "yi1xia4r" or "yīxiàr" without inventing tones: each expected syllable only
 * receives a tone the user actually supplied (digit or tone mark).
 */
function alignToExpected(
  userInput: string,
  expected: readonly ExpectedSyllable[],
): NormalizedSyllable[] {
  const chunks = parseInputChunks(userInput);
  const expectedBases = expected.map((syllable) => syllable.syllable);
  const aligned: NormalizedSyllable[] = [];

  let expectedIndex = 0;
  for (const chunk of chunks) {
    const split = trySplitChunk(chunk, expectedBases, expectedIndex);
    if (split !== null) {
      aligned.push(...split);
      expectedIndex += split.length;
    } else {
      aligned.push(chunkToSyllable(chunk));
      expectedIndex += 1;
    }
  }

  return aligned;
}

interface SyllableComparison {
  syllableOk: boolean[];
  toneOk: boolean[];
  correct: boolean;
}

function compareSyllables(
  actual: readonly NormalizedSyllable[],
  expected: readonly ExpectedSyllable[],
): SyllableComparison {
  const syllableOk = expected.map((expectedSyllable, index) => {
    const actualSyllable = actual[index];
    return actualSyllable?.syllable === expectedSyllable.syllable;
  });

  const toneOk = expected.map((expectedSyllable, index) => {
    const actualSyllable = actual[index];
    if (actualSyllable === undefined) return false;

    if (expectedSyllable.tone === 0) {
      return actualSyllable.tone === null || actualSyllable.tone === 0;
    }
    return actualSyllable.tone === expectedSyllable.tone;
  });

  const correct =
    actual.length === expected.length &&
    syllableOk.every(Boolean) &&
    toneOk.every(Boolean);

  return { syllableOk, toneOk, correct };
}

/**
 * Grade a typed pinyin answer against CEDICT numbered pinyin.
 *
 * Every syllable must match and tones must match exactly. A neutral expected
 * syllable accepts no tone or an explicit 0/5; a non-neutral expected syllable
 * rejects a toneless answer. Length mismatch fails.
 */
export function gradePinyin(userInput: string, expectedPinyinNum: string): boolean {
  const expected = parseExpected(expectedPinyinNum);
  const actual = alignToExpected(userInput, expected);
  return compareSyllables(actual, expected).correct;
}

/**
 * Per-syllable comparison for UI feedback ("what was wrong").
 *
 * `expected` always uses numeric tones (neutral → 0). `user` is normalized
 * against the expected syllable template, so concatenated answers are aligned
 * when possible. `syllableOk`/`toneOk` are indexed by expected syllable;
 * missing user syllables are false. Extra user syllables make `correct` false
 * but do not produce diff entries. `correct` always equals
 * `gradePinyin(userInput, expectedPinyinNum)`.
 */
export function pinyinDiff(
  userInput: string,
  expectedPinyinNum: string,
): {
  user: { syllable: string; tone: number | null }[];
  expected: { syllable: string; tone: number }[];
  syllableOk: boolean[];
  toneOk: boolean[];
  correct: boolean;
} {
  const expected = parseExpected(expectedPinyinNum);
  const user = alignToExpected(userInput, expected);
  const { syllableOk, toneOk, correct } = compareSyllables(user, expected);
  return { user, expected, syllableOk, toneOk, correct };
}

/** Grade a hanzi answer: trim, then exact string equality. */
export function gradeHanzi(input: string, expected: string): boolean {
  return input.trim() === expected.trim();
}
