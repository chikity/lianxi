/**
 * Upsert the generated HSK 1–3 words and hanzi into Postgres.
 *
 * Words come from two snapshots: hsk1-words.json (level 1) and
 * hsk23-words.json (levels 2–3); hskLevel on each row distinguishes them.
 *
 * Run with: npm run content:import   (DATABASE_URL is loaded from .env)
 */
import "dotenv/config";

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { and, gte, inArray, lte, sql } from "drizzle-orm";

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
const words1Path = join(repoRoot, "src", "content", "hsk1-words.json");
const words23Path = join(repoRoot, "src", "content", "hsk23-words.json");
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
  const words1File = readJson<WordsFile>(words1Path);
  if (!existsSync(words23Path)) {
    throw new Error(
      `[import] missing ${words23Path} — run "npm run content:build" first.`,
    );
  }
  const words23File = readJson<WordsFile>(words23Path);
  const hanziFile = readJson<HanziFile>(hanziPath);
  const allWords = [...words1File.words, ...words23File.words];

  if (allWords.length === 0) {
    throw new Error(`[import] no words found in ${words1Path} / ${words23Path}`);
  }
  if (hanziFile.chars.length === 0) {
    throw new Error(`[import] no chars found in ${hanziPath}`);
  }

  const snapshotByLevel = new Map<number, number>();
  for (const word of allWords) {
    snapshotByLevel.set(word.hskLevel, (snapshotByLevel.get(word.hskLevel) ?? 0) + 1);
  }
  console.log(
    `[import] snapshot words: total ${allWords.length} ` +
      `(level 1: ${snapshotByLevel.get(1) ?? 0}, 2: ${snapshotByLevel.get(2) ?? 0}, 3: ${snapshotByLevel.get(3) ?? 0})`,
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

  // Reconcile the snapshot's level range (1–3). The word unique key is
  // (simplified, pinyin_num), so a rebuild that selects a different reading
  // can leave an old variant behind; delete every level 1–3 row whose key is
  // no longer in the snapshot. Rows outside levels 1–3 are left untouched.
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
      and(gte(schema.words.hskLevel, 1), lte(schema.words.hskLevel, 3)),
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
      and(gte(schema.hanzi.hskMinLevel, 1), lte(schema.hanzi.hskMinLevel, 3)),
    );
  const staleHanziIds = existingHanzi
    .filter((row) => !charSet.has(row.char))
    .map((row) => row.id);
  if (staleHanziIds.length > 0) {
    await db.delete(schema.hanzi).where(inArray(schema.hanzi.id, staleHanziIds));
  }
  console.log(`[import] pruned stale hanzi: ${staleHanziIds.length}`);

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

  console.log(`[import] verify: words table has ${wordCount.count} rows total`);
  console.log(`[import] verify: hanzi table has ${hanziCount.count} rows total`);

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
