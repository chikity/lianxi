/**
 * Upsert the generated HSK 1–9 words, hanzi and sentence bank into Postgres.
 *
 * Words come from three snapshots: hsk1-words.json (level 1), hsk23-words.json
 * (levels 2–3) and hsk49-words.json (levels 4–9); hskLevel on each row
 * distinguishes them. Sentences come from sentences.json; each sentence's
 * `wordLinks` (unique simplified forms) is resolved to words.id and written to
 * sentence_words.
 *
 * Run with: npm run content:import   (DATABASE_URL is loaded from .env)
 */
import "dotenv/config";

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";

import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { definitionOverrides } from "./definition-overrides";
import { grammarExplanations } from "./grammar-explanations";

type WordJson = {
  simplified: string;
  traditional: string;
  pinyinNum: string;
  pinyinMarked: string;
  tones: number[];
  definitions: string[];
  hskLevel: number;
  frequencyRank: number | null;
};

type CharJson = {
  char: string;
  traditional: string | null;
  readings: { pinyinNum: string; pinyinMarked: string; gloss: string[] }[];
  meanings: string[];
  strokeCount: number;
  strokeData: { strokes: string[]; medians: number[][][] } | null;
  hskMinLevel: number;
};

type WordsFile = { words: WordJson[] };
type HanziFile = { chars: CharJson[] };

type SentenceJson = {
  id: string;
  hskLevel: number;
  topic: string | null;
  sentenceType: string | null;
  chinese: string;
  traditional: string;
  pinyinMarked: string;
  pinyinNumbered: string;
  translationEn: string;
  tokens: { word: string; pinyin: string; gloss: string }[];
  grammarPoints: string[];
  audioNormal: string | null;
  audioSlow: string | null;
  wordLinks: string[];
};

type SentencesFile = { sentences: SentenceJson[] };

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const words1Path = join(repoRoot, "src", "content", "hsk1-words.json");
const words23Path = join(repoRoot, "src", "content", "hsk23-words.json");
const words49Path = join(repoRoot, "src", "content", "hsk49-words.json");
const hanziPath = join(repoRoot, "src", "content", "hanzi.json");
const sentencesPath = join(repoRoot, "src", "content", "sentences.json");

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

/**
 * Grammar-point identity: lowercase, punctuation/symbols removed, whitespace
 * collapsed. Parenthetical glosses survive as words, so "您 (polite you)" and
 * "您 (formal you)" stay distinct curated points.
 */
function normalizeGrammarKey(display: string): string {
  return display
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type GrammarPointAccumulator = {
  key: string;
  display: string;
  level: number;
  frequency: number;
  sentenceIds: string[];
  firstSeenLevel: number;
};

async function main(): Promise<void> {
  const words1File = readJson<WordsFile>(words1Path);
  if (!existsSync(words23Path)) {
    throw new Error(
      `[import] missing ${words23Path} — run "npm run content:build" first.`,
    );
  }
  if (!existsSync(words49Path)) {
    throw new Error(
      `[import] missing ${words49Path} — run "npm run content:build" first.`,
    );
  }
  const words23File = readJson<WordsFile>(words23Path);
  const words49File = readJson<WordsFile>(words49Path);
  const hanziFile = readJson<HanziFile>(hanziPath);
  const snapshotWords = [
    ...words1File.words,
    ...words23File.words,
    ...words49File.words,
  ];

  const usedDefinitionOverrides = new Set<string>();
  const allWords = snapshotWords.map((word) => {
    const key = `${word.simplified}|${word.pinyinNum}`;
    const override = definitionOverrides[key];
    if (override === undefined) return word;
    usedDefinitionOverrides.add(key);
    return { ...word, definitions: override };
  });
  const unusedDefinitionOverrides = Object.keys(definitionOverrides).filter(
    (key) => !usedDefinitionOverrides.has(key),
  );
  console.log(
    `[import] definition overrides applied: ${usedDefinitionOverrides.size}/${Object.keys(definitionOverrides).length}`,
  );
  if (unusedDefinitionOverrides.length > 0) {
    console.warn(
      `[import] definition override keys matched nothing: ${unusedDefinitionOverrides.join(", ")}`,
    );
  }

  if (allWords.length === 0) {
    throw new Error(
      `[import] no words found in ${words1Path} / ${words23Path} / ${words49Path}`,
    );
  }
  if (hanziFile.chars.length === 0) {
    throw new Error(`[import] no chars found in ${hanziPath}`);
  }

  const snapshotByLevel = new Map<number, number>();
  for (const word of allWords) {
    snapshotByLevel.set(word.hskLevel, (snapshotByLevel.get(word.hskLevel) ?? 0) + 1);
  }
  const snapshotLevels = [...snapshotByLevel.entries()].sort(
    (a, b) => a[0] - b[0],
  );
  console.log(
    `[import] snapshot words: total ${allWords.length} (` +
      snapshotLevels.map(([level, count]) => `level ${level}: ${count}`).join(", ") +
      ")",
  );

  let wordsTouched = 0;
  for (const batch of chunk(allWords, 100)) {
    const rows = await db
      .insert(schema.words)
      .values(batch)
      .onConflictDoUpdate({
        target: [schema.words.simplified, schema.words.pinyinNum],
        set: {
          traditional: sql`excluded.traditional`,
          pinyinMarked: sql`excluded.pinyin_marked`,
          tones: sql`excluded.tones`,
          definitions: sql`excluded.definitions`,
          hskLevel: sql`excluded.hsk_level`,
          frequencyRank: sql`excluded.frequency_rank`,
        },
      })
      .returning({ id: schema.words.id });
    wordsTouched += rows.length;
  }

  let hanziTouched = 0;
  for (const batch of chunk(hanziFile.chars, 50)) {
    const rows = await db
      .insert(schema.hanzi)
      .values(batch)
      .onConflictDoUpdate({
        target: schema.hanzi.char,
        set: {
          traditional: sql`excluded.traditional`,
          readings: sql`excluded.readings`,
          meanings: sql`excluded.meanings`,
          strokeCount: sql`excluded.stroke_count`,
          strokeData: sql`excluded.stroke_data`,
          hskMinLevel: sql`excluded.hsk_min_level`,
        },
      })
      .returning({ id: schema.hanzi.id });
    hanziTouched += rows.length;
  }

  console.log(`[import] upserted words: ${wordsTouched}`);
  console.log(`[import] upserted hanzi: ${hanziTouched}`);

  // Reconcile the snapshot's level range (1–9). The word unique key is
  // (simplified, pinyin_num), so a rebuild that selects a different reading
  // can leave an old variant behind; delete every level 1–9 row whose key is
  // no longer in the snapshot. Rows outside the range are left untouched.
  const wordKeys = new Set(
    allWords.map((w) => `${w.simplified}\u0000${w.pinyinNum}`),
  );
  const existing = await db
    .select({
      id: schema.words.id,
      simplified: schema.words.simplified,
      pinyinNum: schema.words.pinyinNum,
    })
    .from(schema.words)
    .where(
      and(gte(schema.words.hskLevel, 1), lte(schema.words.hskLevel, 9)),
    );
  const staleIds = existing
    .filter((row) => !wordKeys.has(`${row.simplified}\u0000${row.pinyinNum}`))
    .map((row) => row.id);
  if (staleIds.length > 0) {
    await db.delete(schema.words).where(inArray(schema.words.id, staleIds));
  }
  console.log(`[import] pruned stale words: ${staleIds.length}`);

  const chars = hanziFile.chars.map((c) => c.char);
  const charSet = new Set(chars);
  const existingHanzi = await db
    .select({ id: schema.hanzi.id, char: schema.hanzi.char })
    .from(schema.hanzi)
    .where(
      and(gte(schema.hanzi.hskMinLevel, 1), lte(schema.hanzi.hskMinLevel, 9)),
    );
  const staleHanziIds = existingHanzi
    .filter((row) => !charSet.has(row.char))
    .map((row) => row.id);
  if (staleHanziIds.length > 0) {
    await db.delete(schema.hanzi).where(inArray(schema.hanzi.id, staleHanziIds));
  }
  console.log(`[import] pruned stale hanzi: ${staleHanziIds.length}`);

  // Sentence bank snapshot (levels 1–9). Upsert sentences, prune stale level
  // 1–9 rows (FK cascade removes their links), then rebuild sentence_words:
  // one bulk delete for the snapshot + batched insert (deduped pairs).
  if (!existsSync(sentencesPath)) {
    throw new Error(
      `[import] missing ${sentencesPath} — run "npm run content:build" first.`,
    );
  }
  const sentencesFile = readJson<SentencesFile>(sentencesPath);
  if (sentencesFile.sentences.length === 0) {
    throw new Error(`[import] no sentences found in ${sentencesPath}`);
  }

  const sentenceRows = sentencesFile.sentences.map((sentence) => {
    const { wordLinks: _wordLinks, ...row } = sentence;
    return row;
  });

  // `sid` is a NOT NULL integer surrogate with a unique index (backfilled on
  // existing rows). Existing rows keep their sid: load the current id→sid map
  // and max once. New ids get sequential sids starting at max+1, assigned in
  // id order for determinism. The conflict update deliberately omits sid.
  const existingSentenceSids = await db
    .select({ id: schema.sentences.id, sid: schema.sentences.sid })
    .from(schema.sentences);
  const existingSidById = new Map<string, number>();
  for (const row of existingSentenceSids) existingSidById.set(row.id, row.sid);
  const [maxSidRow] = await db
    .select({ max: sql<number>`coalesce(max(${schema.sentences.sid}), 0)::int` })
    .from(schema.sentences);
  let nextSid = (maxSidRow?.max ?? 0) + 1;

  const newSentenceIds = sentencesFile.sentences
    .map((sentence) => sentence.id)
    .filter((id) => !existingSidById.has(id))
    .sort();
  const newSidById = new Map<string, number>();
  for (const id of newSentenceIds) {
    newSidById.set(id, nextSid);
    nextSid += 1;
  }
  console.log(
    `[import] sentence sid: existing ${existingSidById.size} (max ${maxSidRow?.max ?? 0}), ` +
      `new inserts ${newSentenceIds.length}` +
      (newSentenceIds.length > 0
        ? ` (assigned ${maxSidRow?.max ?? 0}+1..${nextSid - 1})`
        : ""),
  );

  const sentenceRowsWithSid = sentenceRows.map((row) => {
    const sid = existingSidById.get(row.id) ?? newSidById.get(row.id);
    if (sid === undefined) {
      throw new Error(`[import] no sid assigned for sentence ${row.id}`);
    }
    return { ...row, sid };
  });

  let sentencesTouched = 0;
  for (const batch of chunk(sentenceRowsWithSid, 100)) {
    const rows = await db
      .insert(schema.sentences)
      .values(batch)
      .onConflictDoUpdate({
        target: schema.sentences.id,
        set: {
          // sid is intentionally NOT updated: existing rows keep their surrogate.
          hskLevel: sql`excluded.hsk_level`,
          topic: sql`excluded.topic`,
          sentenceType: sql`excluded.sentence_type`,
          chinese: sql`excluded.chinese`,
          traditional: sql`excluded.traditional`,
          pinyinMarked: sql`excluded.pinyin_marked`,
          pinyinNumbered: sql`excluded.pinyin_numbered`,
          translationEn: sql`excluded.translation_en`,
          tokens: sql`excluded.tokens`,
          grammarPoints: sql`excluded.grammar_points`,
          audioNormal: sql`excluded.audio_normal`,
          audioSlow: sql`excluded.audio_slow`,
        },
      })
      .returning({ id: schema.sentences.id });
    sentencesTouched += rows.length;
  }
  console.log(`[import] upserted sentences: ${sentencesTouched}`);

  const sentenceIds = sentencesFile.sentences.map((s) => s.id);
  const sentenceIdSet = new Set(sentenceIds);
  const existingSentences = await db
    .select({ id: schema.sentences.id })
    .from(schema.sentences)
    .where(
      and(
        gte(schema.sentences.hskLevel, 1),
        lte(schema.sentences.hskLevel, 9),
      ),
    );
  const staleSentenceIds = existingSentences
    .filter((row) => !sentenceIdSet.has(row.id))
    .map((row) => row.id);
  if (staleSentenceIds.length > 0) {
    await db
      .delete(schema.sentences)
      .where(inArray(schema.sentences.id, staleSentenceIds));
  }
  console.log(`[import] pruned stale sentences: ${staleSentenceIds.length}`);

  const wordRows = await db
    .select({ id: schema.words.id, simplified: schema.words.simplified })
    .from(schema.words);
  const wordIdBySimplified = new Map<string, number>();
  for (const row of wordRows) wordIdBySimplified.set(row.simplified, row.id);

  const linkRows: { sentenceId: string; wordId: number }[] = [];
  const seenLinks = new Set<string>();
  let unresolvedLinks = 0;
  for (const sentence of sentencesFile.sentences) {
    for (const simplified of sentence.wordLinks) {
      const wordId = wordIdBySimplified.get(simplified);
      if (wordId === undefined) {
        unresolvedLinks += 1;
        continue;
      }
      const key = `${sentence.id}\u0000${wordId}`;
      if (seenLinks.has(key)) continue;
      seenLinks.add(key);
      linkRows.push({ sentenceId: sentence.id, wordId });
    }
  }

  await db
    .delete(schema.sentenceWords)
    .where(inArray(schema.sentenceWords.sentenceId, sentenceIds));
  let linksTouched = 0;
  for (const batch of chunk(linkRows, 1000)) {
    const rows = await db
      .insert(schema.sentenceWords)
      .values(batch)
      .onConflictDoNothing()
      .returning({ id: schema.sentenceWords.id });
    linksTouched += rows.length;
  }
  console.log(
    `[import] inserted sentence links: ${linksTouched}` +
      (unresolvedLinks > 0 ? ` (unresolved keys: ${unresolvedLinks})` : ""),
  );

  // Grammar catalogue: derive points from the sentence snapshot, keep only
  // points mentioned by at least two sentences, and attach the hand-drafted
  // explanation map to the top 100 by frequency. The map is static content,
  // so every attached row is marked provenance "draft".
  const grammarByKey = new Map<string, GrammarPointAccumulator>();
  for (const sentence of sentencesFile.sentences) {
    const seenInSentence = new Set<string>();
    for (const rawPoint of sentence.grammarPoints) {
      const display = rawPoint.trim();
      if (!display) continue;
      const key = normalizeGrammarKey(display);
      if (!key || seenInSentence.has(key)) continue;
      seenInSentence.add(key);

      const existing = grammarByKey.get(key);
      if (!existing) {
        grammarByKey.set(key, {
          key,
          display,
          level: sentence.hskLevel,
          frequency: 1,
          sentenceIds: [sentence.id],
          firstSeenLevel: sentence.hskLevel,
        });
        continue;
      }

      existing.frequency += 1;
      existing.level = Math.min(existing.level, sentence.hskLevel);
      if (existing.sentenceIds.length < 50) {
        existing.sentenceIds.push(sentence.id);
      }
    }
  }

  const grammarRows = [...grammarByKey.values()]
    .filter((row) => row.frequency >= 2)
    .sort(
      (a, b) =>
        b.frequency - a.frequency ||
        a.level - b.level ||
        a.key.localeCompare(b.key),
    );
  const droppedSingles = grammarByKey.size - grammarRows.length;
  const topKeys = new Set(grammarRows.slice(0, 100).map((row) => row.key));
  const usedExplanations = new Set<string>();
  let explained = 0;

  const grammarValues = grammarRows.map((row) => {
    const explanation =
      topKeys.has(row.key) ? grammarExplanations[row.key]?.trim() : undefined;
    if (explanation) {
      usedExplanations.add(row.key);
      explained += 1;
    }
    return {
      key: row.key,
      display: row.display,
      level: row.level,
      frequency: row.frequency,
      sentenceIds: row.sentenceIds,
      firstSeenLevel: row.firstSeenLevel,
      explanation: explanation ?? null,
      explanationProvenance: explanation ? "draft" : null,
    };
  });

  for (const batch of chunk(grammarValues, 100)) {
    await db
      .insert(schema.grammarPoints)
      .values(batch)
      .onConflictDoUpdate({
        target: schema.grammarPoints.key,
        set: {
          display: sql`excluded.display`,
          level: sql`excluded.level`,
          frequency: sql`excluded.frequency`,
          sentenceIds: sql`excluded.sentence_ids`,
          firstSeenLevel: sql`excluded.first_seen_level`,
          explanation: sql`excluded.explanation`,
          explanationProvenance: sql`excluded.explanation_provenance`,
        },
      });
  }

  const derivedKeys = new Set(grammarRows.map((row) => row.key));
  const existingGrammar = await db
    .select({ key: schema.grammarPoints.key })
    .from(schema.grammarPoints);
  const staleGrammarKeys = existingGrammar
    .filter((row) => !derivedKeys.has(row.key))
    .map((row) => row.key);
  if (staleGrammarKeys.length > 0) {
    await db
      .delete(schema.grammarPoints)
      .where(inArray(schema.grammarPoints.key, staleGrammarKeys));
  }

  const unusedExplanations = Object.keys(grammarExplanations).filter(
    (key) => !usedExplanations.has(key),
  );
  console.log(
    `[import] grammar points: ${grammarByKey.size} unique keys, ` +
      `${grammarRows.length} with >=2 sentences, dropped singles ` +
      `${droppedSingles}, explained ${explained}` +
      (unusedExplanations.length > 0
        ? ` (unused drafts: ${unusedExplanations.join(", ")})`
        : ""),
  );
  console.log(
    `[import] pruned stale grammar points: ${staleGrammarKeys.length}`,
  );

  const levelRows = await db
    .select({
      level: schema.words.hskLevel,
      count: sql<number>`count(*)::int`,
    })
    .from(schema.words)
    .groupBy(schema.words.hskLevel)
    .orderBy(schema.words.hskLevel);
  for (const row of levelRows) {
    console.log(`[import] verify: hsk_level ${row.level}: ${row.count} words`);
  }

  const [wordCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.words);
  const [hanziCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.hanzi);

  const [grammarCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.grammarPoints);

  console.log(`[import] verify: words table has ${wordCount.count} rows total`);
  console.log(`[import] verify: hanzi table has ${hanziCount.count} rows total`);
  console.log(
    `[import] verify: grammar_points table has ${grammarCount.count} rows total`,
  );

  const sentenceLevelRows = await db
    .select({
      level: schema.sentences.hskLevel,
      count: sql<number>`count(*)::int`,
    })
    .from(schema.sentences)
    .groupBy(schema.sentences.hskLevel)
    .orderBy(schema.sentences.hskLevel);
  for (const row of sentenceLevelRows) {
    console.log(
      `[import] verify: sentence hsk_level ${row.level}: ${row.count} sentences`,
    );
  }

  const [sentenceCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.sentences);
  const [linkCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.sentenceWords);
  const [distinctLinked] = await db
    .select({ count: sql<number>`count(distinct ${schema.sentenceWords.wordId})::int` })
    .from(schema.sentenceWords);
  const averagePerWord =
    distinctLinked.count > 0 ? linkCount.count / distinctLinked.count : 0;

  console.log(
    `[import] verify: sentences total ${sentenceCount.count}, links total ${linkCount.count}, ` +
      `distinct words linked ${distinctLinked.count}, avg sentences per linked word ${averagePerWord.toFixed(2)}`,
  );

  const [zeroLinked] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.words)
    .leftJoin(
      schema.sentenceWords,
      eq(schema.sentenceWords.wordId, schema.words.id),
    )
    .where(sql`${schema.sentenceWords.wordId} is null`);
  console.log(
    `[import] verify: words with zero linked sentences: ${zeroLinked.count} of ${wordCount.count}`,
  );

  const topWords = await db
    .select({
      simplified: schema.words.simplified,
      hskLevel: schema.words.hskLevel,
      sentenceCount: sql<number>`count(*)::int`,
    })
    .from(schema.sentenceWords)
    .innerJoin(schema.words, eq(schema.sentenceWords.wordId, schema.words.id))
    .groupBy(schema.words.id, schema.words.simplified, schema.words.hskLevel)
    .orderBy(sql`count(*) desc`, schema.words.simplified)
    .limit(10);
  console.log("[import] top-10 words by sentence count:");
  for (const row of topWords) {
    console.log(
      `[import]   ${row.simplified} (L${row.hskLevel}): ${row.sentenceCount}`,
    );
  }

  await db.$client.end();
}

main().catch(async (err: unknown) => {
  console.error(err);
  try {
    await db.$client.end();
  } catch {
    // ignore close errors
  }
  process.exitCode = 1;
});
