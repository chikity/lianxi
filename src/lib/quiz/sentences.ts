import type { InferSelectModel } from "drizzle-orm";
import {
  and,
  asc,
  eq,
  getTableColumns,
  gte,
  inArray,
  like,
} from "drizzle-orm";

import { db } from "@/db";
import {
  hanzi,
  masteryStates,
  sentences,
  sentenceWords,
} from "@/db/schema";

export type SentenceRow = InferSelectModel<typeof sentences>;

/**
 * Client-facing sentence with a per-character "known" mask aligned 1:1 with
 * the characters of `chinese`. Non-CJK characters are always known; a CJK
 * character is known when the user has any hanzi mastery row for it at level
 * >= 1 (any vector).
 */
export type SentenceView = {
  id: string;
  chinese: string;
  traditional: string;
  pinyinMarked: string;
  translationEn: string;
  hskLevel: number;
  charKnown: boolean[];
};

const HAN_CHAR = /\p{Script=Han}/u;

function isCjkIdeograph(char: string): boolean {
  return HAN_CHAR.test(char);
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function charactersOf(text: string): string[] {
  return Array.from(text);
}

async function loadKnownChars(
  userId: number,
  chars: string[],
): Promise<Set<string>> {
  if (chars.length === 0) return new Set();

  const rows = await db
    .selectDistinct({ char: hanzi.char })
    .from(hanzi)
    .innerJoin(
      masteryStates,
      and(
        eq(masteryStates.userId, userId),
        eq(masteryStates.termType, "hanzi"),
        eq(masteryStates.termId, hanzi.id),
        gte(masteryStates.level, 1),
      ),
    )
    .where(inArray(hanzi.char, chars));

  return new Set(rows.map((row) => row.char));
}

async function computeSentenceViews(
  userId: number,
  rows: SentenceRow[],
): Promise<SentenceView[]> {
  if (rows.length === 0) return [];

  const cjkChars = new Set<string>();
  for (const row of rows) {
    for (const char of charactersOf(row.chinese)) {
      if (isCjkIdeograph(char)) cjkChars.add(char);
    }
  }

  const knownChars = await loadKnownChars(userId, [...cjkChars]);

  return rows.map((row) => ({
    id: row.id,
    chinese: row.chinese,
    traditional: row.traditional,
    pinyinMarked: row.pinyinMarked,
    translationEn: row.translationEn,
    hskLevel: row.hskLevel,
    charKnown: charactersOf(row.chinese).map(
      (char) => !isCjkIdeograph(char) || knownChars.has(char),
    ),
  }));
}

/**
 * Compute views for `rows` (up to `limit`). Batch-loads the user's hanzi
 * mastery for the distinct CJK characters across the selected rows; this is
 * per-request/call work only, never cached across requests.
 */
export async function loadSentenceViews(
  userId: number,
  rows: SentenceRow[],
  limit: number,
): Promise<SentenceView[]> {
  const selected = rows.slice(0, Math.max(0, limit));
  return computeSentenceViews(userId, selected);
}

/**
 * Batch word → example sentences lookup (ordered hskLevel ASC, id ASC).
 * Returns up to `limit` views per word; words with no links are absent.
 */
export async function loadExampleSentencesForWords(
  userId: number,
  wordIds: number[],
  limit: number,
): Promise<Map<number, SentenceView[]>> {
  const result = new Map<number, SentenceView[]>();
  const uniqueIds = [...new Set(wordIds)];
  if (uniqueIds.length === 0 || limit <= 0) return result;

  const rows = await db
    .select({ wordId: sentenceWords.wordId, ...getTableColumns(sentences) })
    .from(sentenceWords)
    .innerJoin(sentences, eq(sentences.id, sentenceWords.sentenceId))
    .where(inArray(sentenceWords.wordId, uniqueIds))
    .orderBy(asc(sentences.hskLevel), asc(sentences.id));

  const buckets = new Map<number, SentenceRow[]>();
  for (const row of rows) {
    const { wordId, ...sentence } = row;
    const bucket = buckets.get(wordId) ?? [];
    if (bucket.length >= limit) continue;
    bucket.push(sentence);
    buckets.set(wordId, bucket);
  }

  const flat: { wordId: number; sentence: SentenceRow }[] = [];
  for (const [wordId, bucket] of buckets) {
    for (const sentence of bucket) flat.push({ wordId, sentence });
  }

  const views = await computeSentenceViews(
    userId,
    flat.map((entry) => entry.sentence),
  );

  flat.forEach((entry, index) => {
    const view = views[index];
    if (!view) return;
    const list = result.get(entry.wordId) ?? [];
    list.push(view);
    result.set(entry.wordId, list);
  });

  return result;
}

/** Up to `limit` sentences whose `chinese` contains `char` (hskLevel, id order). */
export async function loadExampleSentencesForHanzi(
  userId: number,
  char: string,
  limit: number,
): Promise<SentenceView[]> {
  if (limit <= 0) return [];

  const rows = await db
    .select()
    .from(sentences)
    .where(like(sentences.chinese, `%${escapeLike(char)}%`))
    .orderBy(asc(sentences.hskLevel), asc(sentences.id))
    .limit(limit);

  return loadSentenceViews(userId, rows, limit);
}
