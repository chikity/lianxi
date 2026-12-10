import type { InferSelectModel } from "drizzle-orm";

import type { hanzi, words } from "@/db/schema";
import { HANDWRITING_ENABLED } from "@/lib/flags";
import { toMarkedPinyin, tonesOf } from "@/lib/srs";

import {
  loadExampleSentencesForWords,
  type SentenceView,
} from "./sentences";

export type WordRow = InferSelectModel<typeof words>;
export type HanziRow = InferSelectModel<typeof hanzi>;
export type TermType = "word" | "hanzi";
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

/**
 * Pick three distinct distractors, preferring `preferredTexts` and falling
 * back to `fallbackTexts`. Returns null when three cannot be sourced.
 */
function pickDistractors(
  correctText: string,
  preferredTexts: readonly string[],
  fallbackTexts: readonly string[],
): string[] | null {
  const seen = new Set<string>([correctText]);
  const picked: string[] = [];

  for (const group of [preferredTexts, fallbackTexts]) {
    for (const candidate of shuffle(group)) {
      const text = candidate.trim();
      if (text.length === 0 || seen.has(text)) continue;
      seen.add(text);
      picked.push(text);
      if (picked.length === MC_OPTION_COUNT - 1) return picked;
    }
  }

  return null;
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
  const correct = correctText.trim();
  if (correct.length === 0) return null;

  const distractors = pickDistractors(correct, preferredTexts, fallbackTexts);
  if (!distractors) return null;

  const options = shuffle([correct, ...distractors]).map((text) => ({
    id: crypto.randomUUID(),
    text,
  }));
  const correctOption = options.find((option) => option.text === correct);
  if (!correctOption) return null;

  return { options, correctOptionId: correctOption.id };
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

      // Prefer distractors with the same syllable count (MC parity with
      // renshuu); fall back to any other word when there aren't enough.
      const syllableCount = countSyllables(word.pinyinNum);
      const preferred: string[] = [];
      const fallback: string[] = [];
      for (const other of pool) {
        if (other.id === word.id) continue;
        const text = wordPinyinText(other);
        if (!text) continue;
        if (countSyllables(other.pinyinNum) === syllableCount) {
          preferred.push(text);
        } else {
          fallback.push(text);
        }
      }

      const mc = buildMcOptions(correct, preferred, fallback);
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

      // Prefer same-syllable-count tone patterns, then any other word.
      const preferred: string[] = [];
      const fallback: string[] = [];
      for (const other of pool) {
        if (other.id === word.id || other.tones.length === 0) continue;
        const text = toneSequenceText(other.tones);
        if (other.tones.length === word.tones.length) {
          preferred.push(text);
        } else {
          fallback.push(text);
        }
      }

      const mc = buildMcOptions(correct, preferred, fallback);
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

  for (const entry of input.queue) {
    if (input.termType === "word") {
      const word = input.wordsById.get(entry.termId);
      if (!word) continue;
      const question = buildWordQuestion(
        entry,
        word,
        input.wordPool,
        input.preferTraditional,
      );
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
    const question = buildHanziQuestion(entry, term, input.hanziPool);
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
    (q.termType === "word" || q.termType === "hanzi") &&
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
