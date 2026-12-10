import { segment } from "@/lib/segment";

/**
 * Pure text-analysis core: dictionary rows in, analyzed segments + stats out.
 * Simplified-only in v1 (the words dictionary is keyed by simplified forms).
 */

export type AnalyzerWordRow = {
  id: number;
  simplified: string;
  pinyinMarked: string;
  definitions: string[];
  hskLevel: number;
  mastery: number | null;
};

export type AnalyzerHanziRow = {
  id: number;
  char: string;
  readings: { pinyinMarked: string }[];
  meanings: string[];
  hskMinLevel: number;
  mastery: number | null;
};

export type AnalyzerSegmentKind = "word" | "char" | "unknown";

export type AnalyzerSegment = {
  text: string;
  termId: number | null;
  kind: AnalyzerSegmentKind;
  pinyin: string;
  gloss: string;
  hskLevel: number | null;
  mastery: number | null;
};

export type AnalyzerLevelStat = {
  level: number;
  total: number;
  known: number;
};

export type AnalyzerStats = {
  chars: number;
  words: number;
  uniqueUnknown: number;
  knownPercent: number;
  byLevel: AnalyzerLevelStat[];
};

export type AnalyzerAnalysis = {
  segments: AnalyzerSegment[];
  stats: AnalyzerStats;
};

const HAN_CHARACTER = /\p{Script=Han}/u;

export function isKnownMastery(mastery: number | null): boolean {
  return mastery !== null && mastery >= 1;
}

function isCjkContent(text: string): boolean {
  return Array.from(text).some((char) => HAN_CHARACTER.test(char));
}

export function analyzeText(
  text: string,
  words: readonly AnalyzerWordRow[],
  hanzi: readonly AnalyzerHanziRow[],
): AnalyzerAnalysis {
  const wordBySimplified = new Map(
    words.map((word) => [word.simplified, word]),
  );
  const hanziByChar = new Map(hanzi.map((term) => [term.char, term]));

  // Simplified-only v1: no traditional→simplified resolution.
  const dictionary = new Set(words.map((word) => word.simplified));
  const tokens = segment(text, dictionary);

  const segments: AnalyzerSegment[] = tokens.map((token) => {
    const word = token.known
      ? wordBySimplified.get(token.token)
      : undefined;
    if (word) {
      return {
        text: token.token,
        termId: word.id,
        kind: "word",
        pinyin: word.pinyinMarked,
        gloss: word.definitions[0] ?? "",
        hskLevel: word.hskLevel,
        mastery: word.mastery,
      };
    }

    const char = hanziByChar.get(token.token);
    if (char) {
      return {
        text: token.token,
        termId: char.id,
        kind: "char",
        pinyin: char.readings[0]?.pinyinMarked ?? "",
        gloss: char.meanings[0] ?? "",
        hskLevel: char.hskMinLevel,
        mastery: char.mastery,
      };
    }

    return {
      text: token.token,
      termId: null,
      kind: "unknown",
      pinyin: "",
      gloss: "",
      hskLevel: null,
      mastery: null,
    };
  });

  // Coverage counts Chinese content only (words/chars + CJK unknown runs);
  // punctuation, spaces and Latin text do not drag the percentage down.
  const contentSegments = segments.filter(
    (segment) => segment.kind !== "unknown" || isCjkContent(segment.text),
  );
  const contentChars = contentSegments.reduce(
    (total, segment) => total + Array.from(segment.text).length,
    0,
  );
  const knownChars = contentSegments.reduce(
    (total, segment) =>
      total +
      (isKnownMastery(segment.mastery)
        ? Array.from(segment.text).length
        : 0),
    0,
  );

  const unknownWordIds = new Set<number>();
  const levelCounts = new Map<number, { total: number; known: number }>();

  for (const segment of segments) {
    if (segment.kind !== "word") continue;

    if (!isKnownMastery(segment.mastery) && segment.termId !== null) {
      unknownWordIds.add(segment.termId);
    }

    if (segment.hskLevel !== null) {
      const bucket = levelCounts.get(segment.hskLevel) ?? {
        total: 0,
        known: 0,
      };
      bucket.total += 1;
      if (isKnownMastery(segment.mastery)) bucket.known += 1;
      levelCounts.set(segment.hskLevel, bucket);
    }
  }

  return {
    segments,
    stats: {
      chars: Array.from(text).length,
      words: segments.filter((segment) => segment.kind === "word").length,
      uniqueUnknown: unknownWordIds.size,
      knownPercent:
        contentChars > 0 ? Math.round((knownChars / contentChars) * 100) : 0,
      byLevel: [...levelCounts.entries()]
        .map(([level, counts]) => ({
          level,
          total: counts.total,
          known: counts.known,
        }))
        .sort((a, b) => a.level - b.level),
    },
  };
}
