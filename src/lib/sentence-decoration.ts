import type { SentenceView } from "@/components/api-types";

/** CJK ideographs (incl. iteration marks + ext ranges) that carry a pinyin syllable. */
export const syllableCharacter =
  /[\u3005\u3006\u303b\u3400-\u9fff\u{20000}-\u{2a6df}]/u;

/** Study Club wash tints, cycled by matched-pair order. */
export const matchTints = [
  "var(--wash-1)",
  "var(--wash-2)",
  "var(--wash-3)",
  "var(--wash-4)",
  "var(--wash-5)",
];

export interface EnglishWash {
  start: number;
  end: number;
  tint: string;
}

export interface MatchDecoration {
  chinese: Map<number, string>;
  english: EnglishWash[];
}

function findTokenRange(
  characters: string[],
  tokenWord: string,
  cursor: number,
): { start: number; end: number } | null {
  const target = Array.from(tokenWord);
  if (target.length === 0) return null;

  for (let start = cursor; start + target.length <= characters.length; start += 1) {
    let matches = true;
    for (let offset = 0; offset < target.length; offset += 1) {
      if (characters[start + offset] !== target[offset]) {
        matches = false;
        break;
      }
    }
    if (matches) return { start, end: start + target.length };
  }

  return null;
}

/**
 * Build the color-match decoration for an example sentence:
 * hanzi character ranges <-> English word spans, tinted by pair order.
 * Degrades to null whenever any part of the walk or the payload shapes
 * cannot be trusted. A conflicting pair (an English word claimed twice)
 * drops alone — the rest keep their washes.
 */
export function buildMatchDecoration(
  sentence: Pick<SentenceView, "chinese" | "tokens" | "alignment">,
  englishWords: string[],
): MatchDecoration | null {
  const tokens = sentence.tokens;
  const alignment = sentence.alignment;

  if (
    !tokens ||
    !alignment ||
    tokens.length === 0 ||
    tokens.length !== alignment.length
  ) {
    return null;
  }

  const characters = Array.from(sentence.chinese);
  const pairs: {
    start: number;
    end: number;
    englishStart: number;
    englishEnd: number;
  }[] = [];
  const coveredEnglishIndexes = new Set<number>();
  let cursor = 0;

  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (!token) return null;

    const range = findTokenRange(characters, token.word, cursor);
    if (!range) return null;
    cursor = range.end;

    const englishSpan = alignment[index];
    if (englishSpan === null || englishSpan === undefined) continue;
    // Legacy numeric alignment entries are deliberately unusable.
    if (typeof englishSpan !== "object") return null;

    const { start, length } = englishSpan;
    const end = start + length;
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(length) ||
      start < 0 ||
      length < 1 ||
      end > englishWords.length
    ) {
      return null;
    }

    // Never reuse an English word: drop just this pair, keep the rest.
    let conflicts = false;
    for (let englishIndex = start; englishIndex < end; englishIndex++) {
      if (coveredEnglishIndexes.has(englishIndex)) {
        conflicts = true;
        break;
      }
    }
    if (conflicts) continue;

    // Punctuation and other non-hanzi tokens never participate in a wash.
    if (!Array.from(token.word).some((character) => syllableCharacter.test(character))) {
      continue;
    }

    for (let englishIndex = start; englishIndex < end; englishIndex++) {
      coveredEnglishIndexes.add(englishIndex);
    }
    pairs.push({ ...range, englishStart: start, englishEnd: end });
  }

  if (pairs.length === 0) return null;

  const decoration: MatchDecoration = {
    chinese: new Map(),
    english: [],
  };

  pairs.forEach((pair, pairIndex) => {
    const tint = matchTints[pairIndex % matchTints.length] ?? matchTints[0];
    if (!tint) return;

    decoration.english.push({
      start: pair.englishStart,
      end: pair.englishEnd,
      tint,
    });
    for (let index = pair.start; index < pair.end; index++) {
      const character = characters[index];
      if (character && syllableCharacter.test(character)) {
        decoration.chinese.set(index, tint);
      }
    }
  });

  return decoration;
}

export interface CharacterCell {
  character: string;
  syllable: string | null;
  showPinyin: boolean;
}

/** Align a sentence's hanzi cells with syllables and the known-char mask. */
export function alignSentenceCharacters(
  sentence: Pick<SentenceView, "chinese" | "pinyinMarked" | "charKnown">,
): CharacterCell[] | null {
  const characters = Array.from(sentence.chinese);
  const syllables = sentence.pinyinMarked.trim().split(/\s+/).filter(Boolean);

  if (characters.length === 0 || characters.length !== sentence.charKnown.length) {
    return null;
  }

  const syllableCharacterCount = characters.filter((character) =>
    syllableCharacter.test(character),
  ).length;

  if (syllableCharacterCount !== syllables.length) {
    return null;
  }

  let syllableIndex = 0;

  return characters.map((character, index) => {
    if (!syllableCharacter.test(character)) {
      return { character, syllable: null, showPinyin: false };
    }

    const syllable = syllables[syllableIndex] ?? "";
    syllableIndex += 1;

    return {
      character,
      syllable,
      showPinyin: sentence.charKnown[index] === false,
    };
  });
}
