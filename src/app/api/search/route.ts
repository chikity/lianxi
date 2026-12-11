import { NextResponse } from "next/server";
import {
  and,
  asc,
  eq,
  ilike,
  inArray,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { hanzi, masteryStates, words } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { segment } from "@/lib/segment";

const PAGE_SIZE = 20;

const searchSchema = z.object({
  q: z.string().trim().max(100).default(""),
  type: z.enum(["word", "hanzi"]).default("word"),
  page: z.coerce.number().int().min(1).default(1),
});

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * Tone-insensitive pinyin letters: strip tone marks/digits/spaces and
 * normalize ü / u: to v so "zhōngguó" and "zhongguo" compare equal.
 */
function normalizePinyinQuery(input: string): string {
  return input
    .toLowerCase()
    .replace(/ü/g, "v")
    .replace(/u:/g, "v")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[0-9\s'’]/g, "");
}

function wordMatchCondition(term: string): SQL<unknown> {
  const pattern = `%${escapeLike(term)}%`;
  const parts: SQL<unknown>[] = [
    ilike(words.simplified, pattern),
    ilike(words.traditional, pattern),
    // English substring across the definitions array.
    sql`${words.definitions}::text ILIKE ${pattern}`,
  ];

  const normalized = normalizePinyinQuery(term);
  if (normalized.length > 0) {
    const pinyinPattern = `%${escapeLike(normalized)}%`;
    parts.push(
      sql`replace(replace(regexp_replace(lower(${words.pinyinNum}), '[0-9[:space:]]', '', 'g'), 'u:', 'v'), 'ü', 'v') LIKE ${pinyinPattern}`,
    );
  }

  return or(...parts) ?? sql`false`;
}

async function loadWordDictionary(userId: number): Promise<Set<string>> {
  const rows = await db
    .select({ simplified: words.simplified, traditional: words.traditional })
    .from(words)
    .where(
      or(isNull(words.ownerUserId), eq(words.ownerUserId, userId)),
    );

  const dictionary = new Set<string>();
  for (const row of rows) {
    dictionary.add(row.simplified);
    dictionary.add(row.traditional);
  }
  return dictionary;
}

async function masteryFor(
  userId: number,
  termType: "word" | "hanzi",
  termIds: number[],
): Promise<Map<number, number>> {
  if (termIds.length === 0) return new Map();

  const rows = await db
    .select({
      termId: masteryStates.termId,
      level: sql<number>`min(${masteryStates.level})::int`,
    })
    .from(masteryStates)
    .where(
      and(
        eq(masteryStates.userId, userId),
        eq(masteryStates.termType, termType),
        inArray(masteryStates.termId, termIds),
      ),
    )
    .groupBy(masteryStates.termId);

  return new Map(rows.map((row) => [row.termId, Number(row.level)]));
}

async function searchWords(userId: number, q: string, page: number) {
  // Multi-token queries: segment the input over the word dictionary and search
  // every known segment, OR-merging the matches (a row can match only once).
  // The dictionary is library + this user's custom words; results are the same
  // ownership scope so another user's private word never leaks.
  const dictionary = await loadWordDictionary(userId);
  const knownSegments = [
    ...new Set(
      segment(q, dictionary)
        .filter((token) => token.known)
        .map((token) => token.token),
    ),
  ];
  const terms = knownSegments.length > 0 ? knownSegments : [q];

  const match = or(...terms.map(wordMatchCondition)) ?? sql`false`;
  const where = and(
    match,
    or(isNull(words.ownerUserId), eq(words.ownerUserId, userId)),
  );

  const [totalRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(words)
    .where(where);

  const rows = await db
    .select({
      id: words.id,
      simplified: words.simplified,
      traditional: words.traditional,
      pinyinMarked: words.pinyinMarked,
      definitions: words.definitions,
      ownerUserId: words.ownerUserId,
    })
    .from(words)
    .where(where)
    // Library words keep their frequency order; custom rows have no rank and
    // sort last rather than jumping to the top.
    .orderBy(asc(words.frequencyRank), asc(words.id))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  const mastery = await masteryFor(
    userId,
    "word",
    rows.map((row) => row.id),
  );

  return {
    total: Number(totalRow?.count ?? 0),
    page,
    pageSize: PAGE_SIZE,
    results: rows.map((row) => ({
      id: row.id,
      simplified: row.simplified,
      traditional: row.traditional,
      pinyinMarked: row.pinyinMarked,
      definitions: row.definitions.slice(0, 2),
      mastery: mastery.get(row.id) ?? null,
      ownWord: row.ownerUserId !== null,
    })),
  };
}

async function searchHanzi(userId: number, q: string, page: number) {
  const parts: SQL<unknown>[] = [
    // Exact matches and contains-matches are both covered here.
    ilike(hanzi.char, `%${escapeLike(q)}%`),
  ];

  const numeric = /^\d+$/.test(q) ? Number(q) : null;
  if (numeric !== null && numeric >= 1 && numeric <= 30) {
    parts.push(eq(hanzi.strokeCount, numeric));
  }

  const where = or(...parts) ?? sql`false`;

  const [totalRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(hanzi)
    .where(where);

  const rows = await db
    .select({
      id: hanzi.id,
      char: hanzi.char,
      traditional: hanzi.traditional,
      strokeCount: hanzi.strokeCount,
      readings: hanzi.readings,
      meanings: hanzi.meanings,
    })
    .from(hanzi)
    .where(where)
    .orderBy(asc(hanzi.id))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  const mastery = await masteryFor(
    userId,
    "hanzi",
    rows.map((row) => row.id),
  );

  return {
    total: Number(totalRow?.count ?? 0),
    page,
    pageSize: PAGE_SIZE,
    results: rows.map((row) => ({
      id: row.id,
      char: row.char,
      traditional: row.traditional,
      strokeCount: row.strokeCount,
      pinyinMarked: row.readings[0]?.pinyinMarked ?? "",
      meanings: row.meanings.slice(0, 2),
      mastery: mastery.get(row.id) ?? null,
    })),
  };
}

export async function GET(request: Request) {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  const url = new URL(request.url);
  const parsed = searchSchema.safeParse(
    Object.fromEntries(url.searchParams.entries()),
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid search query" }, { status: 400 });
  }

  const { q, type, page } = parsed.data;
  if (q.length === 0) {
    return NextResponse.json({ total: 0, page, pageSize: PAGE_SIZE, results: [] });
  }

  const body =
    type === "hanzi"
      ? await searchHanzi(user.id, q, page)
      : await searchWords(user.id, q, page);

  return NextResponse.json(body);
}
