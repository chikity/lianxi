import type { InferSelectModel } from "drizzle-orm";

import type { hanzi, words } from "@/db/schema";

export type WordRow = InferSelectModel<typeof words>;
export type HanziRow = InferSelectModel<typeof hanzi>;
export type TermType = "word" | "hanzi";
export type QuizInputMode = "pinyin" | "mc";

export type QuizOption = {
  id: string;
  text: string;
};

/**
 * Server-side snapshot of one quiz question, persisted in
 * `quiz_sessions.queue`. `correctOptionId` must never be sent to the client.
 */
export type QuestionSnapshot = {
  qid: string;
  termId: number;
  termType: TermType;
  vector: string;
  inputMode: QuizInputMode;
  prompt: string;
  options?: QuizOption[];
  /** Server-side only, for MC grading. */
  correctOptionId?: string;
  /** Set once an answer has been processed; repeats don't re-apply mastery. */
  answered: boolean;
};

export type PublicQuestion = Omit<QuestionSnapshot, "correctOptionId">;

export type QueueEntry = {
  termId: number;
  vector: string;
};

export type BuildQuestionsInput = {
  termType: TermType;
  queue: readonly QueueEntry[];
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

/**
 * Build exactly four distinct options with the correct text shuffled in.
 * Returns null when the schedule is too small to source three distinct
 * distractors — the caller drops that question rather than emit a 3-option MC.
 */
function buildMcOptions(
  correctText: string,
  candidateTexts: readonly string[],
): { options: QuizOption[]; correctOptionId: string } | null {
  const seen = new Set<string>([correctText]);
  const distractors: string[] = [];

  for (const candidate of shuffle(candidateTexts)) {
    const text = candidate.trim();
    if (text.length === 0 || seen.has(text)) continue;
    seen.add(text);
    distractors.push(text);
    if (distractors.length === MC_OPTION_COUNT - 1) break;
  }

  if (distractors.length < MC_OPTION_COUNT - 1) return null;

  const options = shuffle([correctText, ...distractors]).map((text) => ({
    id: crypto.randomUUID(),
    text,
  }));
  const correctOption = options.find((option) => option.text === correctText);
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
): QuestionSnapshot | null {
  switch (entry.vector) {
    case "hanzi→pinyin":
      return baseQuestion(entry, "word", "pinyin", word.simplified);

    case "hanzi→meaning": {
      const correct = firstDefinition(word);
      if (!correct) return null;
      const candidates = pool
        .filter((other) => other.id !== word.id)
        .map(firstDefinition)
        .filter((text): text is string => text !== null);
      const mc = buildMcOptions(correct, candidates);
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
      const candidates = pool
        .filter((other) => other.id !== word.id)
        .map((other) => other.simplified);
      const mc = buildMcOptions(word.simplified, candidates);
      if (!mc) return null;
      return {
        ...baseQuestion(entry, "word", "mc", `English: ${definition}`),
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
      const reading = term.readings[0];
      if (!reading || !nonEmpty(reading.pinyinNum)) return null;
      return baseQuestion(entry, "hanzi", "pinyin", term.char);
    }

    case "meaning": {
      const correct = firstMeaning(term);
      if (!correct) return null;
      const candidates = pool
        .filter((other) => other.id !== term.id)
        .map(firstMeaning)
        .filter((text): text is string => text !== null);
      const mc = buildMcOptions(correct, candidates);
      if (!mc) return null;
      return {
        ...baseQuestion(entry, "hanzi", "mc", term.char),
        options: mc.options,
        correctOptionId: mc.correctOptionId,
      };
    }

    default:
      return null;
  }
}

/**
 * Turn queue entries into persisted question snapshots. Questions whose term
 * content is missing (or cannot form a valid 4-option MC) are skipped.
 */
export function buildQuestions(input: BuildQuestionsInput): QuestionSnapshot[] {
  const questions: QuestionSnapshot[] = [];

  for (const entry of input.queue) {
    if (input.termType === "word") {
      const word = input.wordsById.get(entry.termId);
      if (!word) continue;
      const question = buildWordQuestion(entry, word, input.wordPool);
      if (question) questions.push(question);
      continue;
    }

    const term = input.hanziById.get(entry.termId);
    if (!term) continue;
    const question = buildHanziQuestion(entry, term, input.hanziPool);
    if (question) questions.push(question);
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
    typeof q.termId === "number" &&
    (q.termType === "word" || q.termType === "hanzi") &&
    typeof q.vector === "string" &&
    (q.inputMode === "pinyin" || q.inputMode === "mc") &&
    typeof q.prompt === "string" &&
    typeof q.answered === "boolean" &&
    (q.options === undefined || Array.isArray(q.options)) &&
    (q.correctOptionId === undefined || typeof q.correctOptionId === "string")
  );
}

/** Strip server-only answer data before sending a question to the client. */
export function toPublicQuestion(question: QuestionSnapshot): PublicQuestion {
  const { correctOptionId: _correctOptionId, ...rest } = question;
  return rest;
}
