import type { InferSelectModel } from "drizzle-orm";

import type { hanzi, words } from "@/db/schema";
import { HANDWRITING_ENABLED } from "@/lib/flags";
import { toMarkedPinyin, tonesOf } from "@/lib/srs";

import {
  loadExampleSentencesForWords,
  loadSentenceQuestionData,
  type SentenceQuestionData,
  type SentenceRow,
  type SentenceView,
  type SentenceWordRow,
} from "./sentences";

export type WordRow = InferSelectModel<typeof words>;
export type HanziRow = InferSelectModel<typeof hanzi>;
export type TermType = "word" | "hanzi" | "sentence";
export type QuizInputMode = "pinyin" | "mc" | "write";
export type QueueKind = "review" | "new";

export type QuizOption = {
  id: string;
  text: string;
};

/** Hanzi Writer stroke payload embedded in a write question. */
export type StrokeData = {
  char: string;
  strokes: string[];
  medians: number[][][];
};

/** Teaching content shown before a new term's question. */
export type Introduction = {
  simplified: string;
  traditional: string;
  pinyinMarked: string;
  tones: number[];
  definitions: string[];
  /** Up to 2 examples for word introductions; empty for hanzi. */
  exampleSentences: SentenceView[];
  /** Sentence introductions only: known-char mask for `simplified`. */
  charKnown?: boolean[];
};

/**
 * Server-side snapshot of one quiz question, persisted in
 * `quiz_sessions.queue`. `correctOptionId` must never be sent to the client.
 */
export type QuestionSnapshot = {
  qid: string;
  /** "new" terms get an `introduction` lesson card before the question. */
  kind: QueueKind;
  termId: number;
  termType: TermType;
  vector: string;
  inputMode: QuizInputMode;
  prompt: string;
  options?: QuizOption[];
  /** Pinyin hint line for write questions. */
  pinyin?: string;
  /** Stroke-order data for write questions (null never persisted; dropped). */
  strokeData?: StrokeData | null;
  /** Sentence questions: known-char mask aligned to the full `chinese`. */
  sentenceCharKnown?: boolean[];
  /** Blank questions: target char range in `prompt` (Array.from indices). */
  blank?: { start: number; length: number };
  /** Present only for `kind: "new"`; teaching content, safe for the client. */
  introduction?: Introduction;
  /** Server-side only, for MC grading. */
  correctOptionId?: string;
  /** Set once an answer has been processed; repeats don't re-apply mastery. */
  answered: boolean;
};

export type PublicQuestion = Omit<QuestionSnapshot, "correctOptionId">;

export type QueueEntry = {
  kind: QueueKind;
  termId: number;
  vector: string;
};

export type BuildQuestionsInput = {
  termType: TermType;
  queue: readonly QueueEntry[];
  /** Used to compute sentence `charKnown` masks for word introductions. */
  userId: number;
  /** Display script for word prompts/options (users.preferTraditional). */
  preferTraditional: boolean;
  /** Rows for queue terms, keyed by term id. */
  wordsById: ReadonlyMap<number, WordRow>;
  hanziById: ReadonlyMap<number, HanziRow>;
  /** All terms in the schedule, used to source MC distractors. */
  wordPool: readonly WordRow[];
  hanziPool: readonly HanziRow[];
  /** Schedule-configured vectors; new terms pick one per queue index. */
  vectors?: readonly string[];
  /** Per-session seed for deterministic new-term vector selection. */
  seed?: number;
};

const MC_OPTION_COUNT = 4;

function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

function nonEmpty(value: string | undefined | null): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? value : null;
}

function firstDefinition(word: WordRow): string | null {
  return nonEmpty(word.definitions[0]);
}

function firstMeaning(term: HanziRow): string | null {
  return nonEmpty(term.meanings[0]);
}

function countSyllables(pinyinNum: string): number {
  return pinyinNum.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Tone-insensitive key for the first syllable of numbered pinyin:
 * "Zhong1 guo2" → "zhong", "nu:3" → "nv". Two options count as sharing a
 * first syllable only when this key matches.
 */
function firstSyllableKey(pinyinNum: string): string | null {
  const first = pinyinNum.trim().split(/\s+/)[0];
  if (!first) return null;
  const key = first
    .toLowerCase()
    .replace(/[0-9]/g, "")
    .replace(/u:/g, "v")
    .replace(/ü/g, "v");
  return key.length > 0 ? key : null;
}

/** First tone in a sequence, as a comparison key; null when unknown. */
function firstToneKey(tones: readonly number[]): string | null {
  const first = tones[0];
  return typeof first === "number" ? String(first) : null;
}

/** Preferred display script for a word prompt/option. */
function wordDisplay(word: WordRow, preferTraditional: boolean): string {
  return preferTraditional && word.traditional
    ? word.traditional
    : word.simplified;
}

/** Tone sequence as MC text, e.g. [1, 4] → "1 · 4" (neutral = 0). */
function toneSequenceText(tones: readonly number[]): string {
  return tones.join(" · ");
}

function wordPinyinText(word: WordRow): string | null {
  return nonEmpty(word.pinyinMarked) ?? nonEmpty(toMarkedPinyin(word.pinyinNum));
}

function hanziReadingText(term: HanziRow): string | null {
  const reading = term.readings[0];
  if (!reading) return null;
  return (
    nonEmpty(reading.pinyinMarked) ?? nonEmpty(toMarkedPinyin(reading.pinyinNum))
  );
}

function introductionForWord(
  word: WordRow,
  exampleSentences: SentenceView[],
): Introduction {
  return {
    simplified: word.simplified,
    traditional: word.traditional,
    pinyinMarked: word.pinyinMarked,
    tones: word.tones,
    definitions: word.definitions,
    exampleSentences,
  };
}

function introductionForHanzi(term: HanziRow): Introduction {
  const reading = term.readings[0];
  return {
    simplified: term.char,
    traditional: term.traditional ?? term.char,
    pinyinMarked: (reading && hanziReadingText(term)) ?? "",
    tones: reading ? tonesOf(reading.pinyinNum) : [],
    definitions: term.meanings,
    // No word link for hanzi terms; keeps the payload shape stable.
    exampleSentences: [],
  };
}

export type DistractorCandidate = {
  text: string;
  /**
   * Comparison key for the first syllable (pinyin) or first tone (tone
   * sequences). null means unknown and never counts as distinct.
   */
  first: string | null;
};

function textCandidates(texts: readonly string[]): DistractorCandidate[] {
  return texts.map((text) => ({ text, first: null }));
}

/**
 * Pick three distinct distractors. Within the preferred (same-shape) group,
 * candidates whose first syllable/tone differs from the answer always win;
 * shared-first candidates only fill the remaining slots when the distinct
 * subset is short. The fallback group keeps its existing role and is split
 * the same way as a last resort. Returns null when three cannot be sourced.
 */
/**
 * Pick three distinct distractors. Within the preferred (same-shape) group,
 * candidates whose first syllable/tone MATCHES the answer always win:
 * sharing the first syllable means a learner who recognizes only the
 * first character cannot disambiguate — partial knowledge buys nothing,
 * the question tests the whole word. Distinct-first candidates fill
 * only when the shared subset is short (tiny pools). The fallback
 * group keeps its existing role, split the same way. Returns null when
 * three cannot be sourced.
 */
export function pickDistractorTexts(
  correctText: string,
  correctFirst: string | null,
  preferred: readonly DistractorCandidate[],
  fallback: readonly DistractorCandidate[],
): string[] | null {
  const correct = correctText.trim();
  const seen = new Set<string>([correct]);
  const picked: string[] = [];

  const isShared = (candidate: DistractorCandidate) =>
    correctFirst !== null &&
    candidate.first !== null &&
    candidate.first === correctFirst;
  const isDistinct = (candidate: DistractorCandidate) =>
    correctFirst !== null &&
    candidate.first !== null &&
    candidate.first !== correctFirst;
  const isUnknown = (candidate: DistractorCandidate) =>
    correctFirst === null || candidate.first === null;

  const groups = [
    preferred.filter(isShared),
    preferred.filter(isDistinct),
    fallback.filter(isShared),
    fallback.filter(isDistinct),
    preferred.filter(isUnknown),
    fallback.filter(isUnknown),
  ];

  for (const group of groups) {
    for (const candidate of shuffle(group)) {
      const text = candidate.text.trim();
      if (text.length === 0 || seen.has(text)) continue;
      seen.add(text);
      picked.push(text);
      if (picked.length === MC_OPTION_COUNT - 1) return picked;
    }
  }

  return null;
}

function buildMcOptionsFromCandidates(
  correctText: string,
  correctFirst: string | null,
  preferred: readonly DistractorCandidate[],
  fallback: readonly DistractorCandidate[],
): { options: QuizOption[]; correctOptionId: string } | null {
  const correct = correctText.trim();
  if (correct.length === 0) return null;

  const distractors = pickDistractorTexts(
    correct,
    correctFirst,
    preferred,
    fallback,
  );
  if (!distractors) return null;

  const options = shuffle([correct, ...distractors]).map((text) => ({
    id: crypto.randomUUID(),
    text,
  }));
  const correctOption = options.find((option) => option.text === correct);
  if (!correctOption) return null;

  return { options, correctOptionId: correctOption.id };
}

/**
 * Build exactly four distinct options with the correct text shuffled in.
 * Returns null when the schedule is too small to source three distinct
 * distractors — the caller drops that question rather than emit a 3-option MC.
 */
function buildMcOptions(
  correctText: string,
  preferredTexts: readonly string[],
  fallbackTexts: readonly string[],
): { options: QuizOption[]; correctOptionId: string } | null {
  return buildMcOptionsFromCandidates(
    correctText,
    null,
    textCandidates(preferredTexts),
    textCandidates(fallbackTexts),
  );
}

const WORD_VECTORS = [
  "hanzi→pinyin",
  "hanzi→meaning",
  "meaning→hanzi",
  "tones",
] as const;
const HANZI_VECTORS = ["reading", "meaning", "write"] as const;
const SENTENCE_VECTORS = ["translation", "blank"] as const;

/** Vectors the builder can render for a term type, respecting FF_HANDWRITING. */
function supportedVectors(termType: TermType): readonly string[] {
  switch (termType) {
    case "word":
      return WORD_VECTORS;
    case "hanzi":
      return HANDWRITING_ENABLED ? HANZI_VECTORS : ["reading", "meaning"];
    case "sentence":
      return SENTENCE_VECTORS;
  }
}

/**
 * Deterministic per-question vector choice. The same session seed and queue
 * index always select the same vector; the 32-bit mix (mulberry32's core) is
 * independent of the new-term order shuffle.
 */
export function selectNewTermVector(
  vectors: readonly string[],
  seed: number,
  questionIndex: number,
): string | null {
  if (vectors.length === 0) return null;

  let state = (seed + Math.imul(questionIndex + 1, 0x6d2b79f5)) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const random = ((t ^ (t >>> 14)) >>> 0) / 4294967296;

  return vectors[Math.floor(random * vectors.length)] ?? null;
}

type VectorSelectionInput = {
  termType: TermType;
  vectors?: readonly string[];
  seed?: number;
};

/**
 * Candidate vectors for one queue entry: the seeded pick first, then the
 * entry's own vector, then the rest of the configured list. The extra order
 * lets a new term retry another vector when the picked one lacks content
 * (for example a write question without stroke data).
 */
function newTermVectorCandidates(
  input: VectorSelectionInput,
  entry: QueueEntry,
  questionIndex: number,
): string[] {
  if (entry.kind !== "new") return [entry.vector];

  const configured = input.vectors ?? [];
  const supported = new Set(supportedVectors(input.termType));
  const choices = [
    ...new Set(configured.filter((vector) => supported.has(vector))),
  ];
  if (choices.length === 0) return [entry.vector];

  const selected = selectNewTermVector(
    choices,
    input.seed ?? 0,
    questionIndex,
  );
  const ordered = [selected, entry.vector, ...choices];
  return [
    ...new Set(
      ordered.filter(
        (vector): vector is string =>
          typeof vector === "string" && vector.length > 0,
      ),
    ),
  ];
}

function baseQuestion(
  entry: QueueEntry,
  termType: TermType,
  inputMode: QuizInputMode,
  prompt: string,
): QuestionSnapshot {
  return {
    qid: crypto.randomUUID(),
    kind: entry.kind,
    termId: entry.termId,
    termType,
    vector: entry.vector,
    inputMode,
    prompt,
    answered: false,
  };
}

function buildWordQuestion(
  entry: QueueEntry,
  word: WordRow,
  pool: readonly WordRow[],
  preferTraditional: boolean,
): QuestionSnapshot | null {
  switch (entry.vector) {
    case "hanzi→pinyin": {
      const correct = wordPinyinText(word);
      if (!correct) return null;

      // Prefer same-syllable-count distractors (MC parity with renshuu), and
      // within that pool prefer a different first syllable so the answer's
      // opening sound cannot be guessed by prefix. Fall back to shared-first
      // candidates, then to other syllable counts, only when necessary.
      const syllableCount = countSyllables(word.pinyinNum);
      const preferred: DistractorCandidate[] = [];
      const fallback: DistractorCandidate[] = [];
      for (const other of pool) {
        if (other.id === word.id) continue;
        const text = wordPinyinText(other);
        if (!text) continue;
        const candidate: DistractorCandidate = {
          text,
          first: firstSyllableKey(other.pinyinNum),
        };
        if (countSyllables(other.pinyinNum) === syllableCount) {
          preferred.push(candidate);
        } else {
          fallback.push(candidate);
        }
      }

      const mc = buildMcOptionsFromCandidates(
        correct,
        firstSyllableKey(word.pinyinNum),
        preferred,
        fallback,
      );
      if (!mc) return null;
      return {
        ...baseQuestion(
          entry,
          "word",
          "mc",
          wordDisplay(word, preferTraditional),
        ),
        options: mc.options,
        correctOptionId: mc.correctOptionId,
      };
    }

    case "hanzi→meaning": {
      const correct = firstDefinition(word);
      if (!correct) return null;
      const candidates = pool
        .filter((other) => other.id !== word.id)
        .map(firstDefinition)
        .filter((text): text is string => text !== null);
      const mc = buildMcOptions(correct, [], candidates);
      if (!mc) return null;
      return {
        ...baseQuestion(entry, "word", "mc", word.simplified),
        options: mc.options,
        correctOptionId: mc.correctOptionId,
      };
    }

    case "meaning→hanzi": {
      const definition = firstDefinition(word);
      if (!definition) return null;
      const correct = wordDisplay(word, preferTraditional);
      const candidates = pool
        .filter((other) => other.id !== word.id)
        .map((other) => wordDisplay(other, preferTraditional));
      const mc = buildMcOptions(correct, [], candidates);
      if (!mc) return null;
      return {
        ...baseQuestion(entry, "word", "mc", `English: ${definition}`),
        options: mc.options,
        correctOptionId: mc.correctOptionId,
      };
    }

    case "tones": {
      if (word.tones.length === 0) return null;
      const correct = toneSequenceText(word.tones);

      // Prefer same-length tone patterns, and within that pool prefer a
      // different first tone; then shared-first, then other lengths.
      const preferred: DistractorCandidate[] = [];
      const fallback: DistractorCandidate[] = [];
      for (const other of pool) {
        if (other.id === word.id || other.tones.length === 0) continue;
        const candidate: DistractorCandidate = {
          text: toneSequenceText(other.tones),
          first: firstToneKey(other.tones),
        };
        if (other.tones.length === word.tones.length) {
          preferred.push(candidate);
        } else {
          fallback.push(candidate);
        }
      }

      const mc = buildMcOptionsFromCandidates(
        correct,
        firstToneKey(word.tones),
        preferred,
        fallback,
      );
      if (!mc) return null;
      return {
        ...baseQuestion(
          entry,
          "word",
          "mc",
          wordDisplay(word, preferTraditional),
        ),
        options: mc.options,
        correctOptionId: mc.correctOptionId,
      };
    }

    default:
      // Unknown/inapplicable vector for this schedule: skip rather than guess.
      return null;
  }
}

function buildHanziQuestion(
  entry: QueueEntry,
  term: HanziRow,
  pool: readonly HanziRow[],
): QuestionSnapshot | null {
  switch (entry.vector) {
    case "reading": {
      const correct = hanziReadingText(term);
      if (!correct) return null;
      const candidates = pool
        .filter((other) => other.id !== term.id)
        .map(hanziReadingText)
        .filter((text): text is string => text !== null);
      const mc = buildMcOptions(correct, [], candidates);
      if (!mc) return null;
      return {
        ...baseQuestion(entry, "hanzi", "mc", term.char),
        options: mc.options,
        correctOptionId: mc.correctOptionId,
      };
    }

    case "meaning": {
      const correct = firstMeaning(term);
      if (!correct) return null;
      const candidates = pool
        .filter((other) => other.id !== term.id)
        .map(firstMeaning)
        .filter((text): text is string => text !== null);
      const mc = buildMcOptions(correct, [], candidates);
      if (!mc) return null;
      return {
        ...baseQuestion(entry, "hanzi", "mc", term.char),
        options: mc.options,
        correctOptionId: mc.correctOptionId,
      };
    }

    case "write": {
      // Behind FF_HANDWRITING; skipped even if the vector lingers in settings.
      if (!HANDWRITING_ENABLED) return null;
      const meaning = firstMeaning(term);
      if (!meaning) return null;
      if (!term.strokeData) return null;
      const reading = term.readings[0];
      return {
        ...baseQuestion(
          entry,
          "hanzi",
          "write",
          `Write the character for: ${meaning}`,
        ),
        pinyin: reading?.pinyinMarked ?? "",
        strokeData: {
          char: term.char,
          strokes: term.strokeData.strokes,
          medians: term.strokeData.medians,
        },
      };
    }

    default:
      return null;
  }
}

/**
 * Sentence-schedule questions. Both vectors are MC; charKnown masks are
 * aligned to the full original `chinese`.
 */
function introductionForSentence(
  row: SentenceRow,
  charKnown: boolean[],
): Introduction {
  return {
    simplified: row.chinese,
    traditional: row.traditional,
    pinyinMarked: row.pinyinMarked,
    tones: [],
    definitions: [row.translationEn],
    exampleSentences: [],
    charKnown,
  };
}

/** Longest linked dictionary word; ties break on lowest word id (deterministic). */
function pickLongestLinkedWord(
  linked: readonly SentenceWordRow[],
): SentenceWordRow | null {
  let best: SentenceWordRow | null = null;

  for (const word of linked) {
    if (!best) {
      best = word;
      continue;
    }
    const length = Array.from(word.simplified).length;
    const bestLength = Array.from(best.simplified).length;
    if (length > bestLength || (length === bestLength && word.id < best.id)) {
      best = word;
    }
  }

  return best;
}

/** Code-point index range of `target` inside `chinese`, or null. */
function findTargetRange(
  chinese: string,
  target: string,
): { start: number; length: number } | null {
  const chars = Array.from(chinese);
  const targetChars = Array.from(target);
  if (targetChars.length === 0 || targetChars.length > chars.length) return null;

  for (let start = 0; start + targetChars.length <= chars.length; start += 1) {
    let matches = true;
    for (let offset = 0; offset < targetChars.length; offset += 1) {
      if (chars[start + offset] !== targetChars[offset]) {
        matches = false;
        break;
      }
    }
    if (matches) return { start, length: targetChars.length };
  }

  return null;
}

/** Blank distractors must not equal or overlap the target word textually. */
function isBlankDistractor(candidate: string, target: string): boolean {
  return (
    candidate.length > 0 &&
    candidate !== target &&
    !candidate.includes(target) &&
    !target.includes(candidate)
  );
}

function buildSentenceQuestion(
  entry: QueueEntry,
  row: SentenceRow,
  data: SentenceQuestionData,
  charKnown: boolean[],
): QuestionSnapshot | null {
  if (entry.vector === "translation") {
    const correct = nonEmpty(row.translationEn);
    if (!correct) return null;

    const candidates = (data.translationsByLevel.get(row.hskLevel) ?? [])
      .filter((other) => other.id !== row.id)
      .map((other) => nonEmpty(other.translationEn))
      .filter((text): text is string => text !== null);

    const mc = buildMcOptions(correct, [], candidates);
    if (!mc) return null;

    return {
      ...baseQuestion(entry, "sentence", "mc", row.chinese),
      options: mc.options,
      correctOptionId: mc.correctOptionId,
      sentenceCharKnown: charKnown,
    };
  }

  if (entry.vector === "blank") {
    const linked = data.linkedWordsBySentenceId.get(row.id) ?? [];
    const target = pickLongestLinkedWord(linked);
    if (!target) return null;

    const range = findTargetRange(row.chinese, target.simplified);
    if (!range) return null;

    const targetSyllables = countSyllables(target.pinyinNum);
    const candidates = (data.wordPoolByLevel.get(row.hskLevel) ?? []).filter(
      (word) =>
        word.id !== target.id &&
        isBlankDistractor(word.simplified, target.simplified),
    );

    const preferred = candidates
      .filter((word) => countSyllables(word.pinyinNum) === targetSyllables)
      .map((word) => word.simplified);
    const fallback = candidates
      .filter((word) => countSyllables(word.pinyinNum) !== targetSyllables)
      .map((word) => word.simplified);

    const mc = buildMcOptions(target.simplified, preferred, fallback);
    if (!mc) return null;

    return {
      ...baseQuestion(entry, "sentence", "mc", row.chinese),
      options: mc.options,
      correctOptionId: mc.correctOptionId,
      sentenceCharKnown: charKnown,
      blank: range,
    };
  }

  return null;
}

async function buildSentenceQuestions(
  queue: readonly QueueEntry[],
  userId: number,
  vectors?: readonly string[],
  seed?: number,
): Promise<QuestionSnapshot[]> {
  const sids = [...new Set(queue.map((entry) => entry.termId))];
  const data = await loadSentenceQuestionData(userId, sids);
  const questions: QuestionSnapshot[] = [];

  for (let index = 0; index < queue.length; index += 1) {
    const entry = queue[index];
    if (!entry) continue;

    const row = data.rowsBySid.get(entry.termId);
    if (!row) continue;

    const charKnown = data.charKnownBySid.get(row.sid) ??
      Array.from(row.chinese).map(() => false);

    let question: QuestionSnapshot | null = null;
    for (const vector of newTermVectorCandidates(
      { termType: "sentence", vectors, seed },
      entry,
      index,
    )) {
      const attempt = vector === entry.vector ? entry : { ...entry, vector };
      question = buildSentenceQuestion(attempt, row, data, charKnown);
      if (question) break;
    }

    if (!question) continue;

    questions.push(
      entry.kind === "new"
        ? {
            ...question,
            introduction: introductionForSentence(row, charKnown),
          }
        : question,
    );
  }

  return questions;
}

/**
 * Turn queue entries into persisted question snapshots. Questions whose term
 * content is missing (or cannot form a valid 4-option MC) are skipped.
 *
 * New-term questions also carry an `introduction` lesson card. Typed-pinyin
 * grading remains in the answer route for future opt-in modes; default quiz
 * vectors are all multiple choice.
 */
export async function buildQuestions(
  input: BuildQuestionsInput,
): Promise<QuestionSnapshot[]> {
  if (input.termType === "sentence") {
    return buildSentenceQuestions(
      input.queue,
      input.userId,
      input.vectors,
      input.seed,
    );
  }

  const questions: QuestionSnapshot[] = [];

  // Batch word → examples for new-term introductions (no N+1 per question).
  const newWordIds =
    input.termType === "word"
      ? [
          ...new Set(
            input.queue
              .filter((entry) => entry.kind === "new")
              .map((entry) => entry.termId),
          ),
        ]
      : [];
  const examplesByWord = await loadExampleSentencesForWords(
    input.userId,
    newWordIds,
    2,
  );

  for (let index = 0; index < input.queue.length; index += 1) {
    const entry = input.queue[index];
    if (!entry) continue;

    const vectorCandidates = newTermVectorCandidates(input, entry, index);

    if (input.termType === "word") {
      const word = input.wordsById.get(entry.termId);
      if (!word) continue;

      let question: QuestionSnapshot | null = null;
      for (const vector of vectorCandidates) {
        const attempt = vector === entry.vector ? entry : { ...entry, vector };
        question = buildWordQuestion(
          attempt,
          word,
          input.wordPool,
          input.preferTraditional,
        );
        if (question) break;
      }
      if (!question) continue;

      questions.push(
        entry.kind === "new"
          ? {
              ...question,
              introduction: introductionForWord(
                word,
                examplesByWord.get(word.id) ?? [],
              ),
            }
          : question,
      );
      continue;
    }

    const term = input.hanziById.get(entry.termId);
    if (!term) continue;

    let question: QuestionSnapshot | null = null;
    for (const vector of vectorCandidates) {
      const attempt = vector === entry.vector ? entry : { ...entry, vector };
      question = buildHanziQuestion(attempt, term, input.hanziPool);
      if (question) break;
    }
    if (!question) continue;

    questions.push(
      entry.kind === "new"
        ? { ...question, introduction: introductionForHanzi(term) }
        : question,
    );
  }

  return questions;
}

/** Narrow `quiz_sessions.queue` (jsonb typed `unknown[]`) on read. */
export function parseQuestionQueue(value: unknown): QuestionSnapshot[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isQuestionSnapshot);
}

export function isQuestionSnapshot(value: unknown): value is QuestionSnapshot {
  if (typeof value !== "object" || value === null) return false;
  const q = value as Record<string, unknown>;
  return (
    typeof q.qid === "string" &&
    (q.kind === "review" || q.kind === "new") &&
    typeof q.termId === "number" &&
    (q.termType === "word" ||
      q.termType === "hanzi" ||
      q.termType === "sentence") &&
    typeof q.vector === "string" &&
    (q.inputMode === "pinyin" ||
      q.inputMode === "mc" ||
      q.inputMode === "write") &&
    typeof q.prompt === "string" &&
    typeof q.answered === "boolean" &&
    (q.options === undefined || Array.isArray(q.options)) &&
    (q.pinyin === undefined || typeof q.pinyin === "string") &&
    (q.strokeData === undefined ||
      q.strokeData === null ||
      typeof q.strokeData === "object") &&
    (q.sentenceCharKnown === undefined ||
      Array.isArray(q.sentenceCharKnown)) &&
    (q.blank === undefined ||
      (typeof q.blank === "object" && q.blank !== null)) &&
    (q.introduction === undefined ||
      (typeof q.introduction === "object" && q.introduction !== null)) &&
    (q.correctOptionId === undefined || typeof q.correctOptionId === "string")
  );
}

/** Strip server-only answer data before sending a question to the client. */
export function toPublicQuestion(question: QuestionSnapshot): PublicQuestion {
  const { correctOptionId: _correctOptionId, ...rest } = question;
  return rest;
}
