/**
 * Upsert the generated HSK-1 words and hanzi into Postgres.
 *
 * Run with: npm run content:import   (DATABASE_URL is loaded from .env)
 */
import "dotenv/config";

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { and, eq, inArray, notInArray, sql } from "drizzle-orm";

import { db } from "../src/db";
import * as schema from "../src/db/schema";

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

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const wordsPath = join(repoRoot, "src", "content", "hsk1-words.json");
const hanziPath = join(repoRoot, "src", "content", "hanzi.json");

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

async function main(): Promise<void> {
  const wordsFile = readJson<WordsFile>(wordsPath);
  const hanziFile = readJson<HanziFile>(hanziPath);

  if (wordsFile.words.length === 0) {
    throw new Error(`[import] no words found in ${wordsPath}`);
  }
  if (hanziFile.chars.length === 0) {
    throw new Error(`[import] no chars found in ${hanziPath}`);
  }

  let wordsTouched = 0;
  for (const batch of chunk(wordsFile.words, 100)) {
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

  // Reconcile: the word unique key is (simplified, pinyin_num), so if a rebuild
  // selects a different reading for a word, the old variant would linger. Prune
  // stale HSK-1 rows and rows that are no longer in the generated snapshot.
  const wordKeys = new Set(
    wordsFile.words.map((w) => `${w.simplified}\u0000${w.pinyinNum}`),
  );
  const simplifieds = wordsFile.words.map((w) => w.simplified);
  const existing = await db
    .select({
      id: schema.words.id,
      simplified: schema.words.simplified,
      pinyinNum: schema.words.pinyinNum,
    })
    .from(schema.words)
    .where(
      and(
        inArray(schema.words.simplified, simplifieds),
        eq(schema.words.hskLevel, 1),
      ),
    );
  const staleIds = existing
    .filter((row) => !wordKeys.has(`${row.simplified}\u0000${row.pinyinNum}`))
    .map((row) => row.id);
  if (staleIds.length > 0) {
    await db.delete(schema.words).where(inArray(schema.words.id, staleIds));
  }
  await db
    .delete(schema.words)
    .where(
      and(
        notInArray(schema.words.simplified, simplifieds),
        eq(schema.words.hskLevel, 1),
      ),
    );

  const chars = hanziFile.chars.map((c) => c.char);
  await db
    .delete(schema.hanzi)
    .where(
      and(
        notInArray(schema.hanzi.char, chars),
        eq(schema.hanzi.hskMinLevel, 1),
      ),
    );

  console.log(`[import] pruned stale words: ${staleIds.length}`);

  const [wordCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.words);
  const [hanziCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.hanzi);

  console.log(`[import] verify: words table has ${wordCount.count} rows`);
  console.log(`[import] verify: hanzi table has ${hanziCount.count} rows`);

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
