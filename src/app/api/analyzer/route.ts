import { NextResponse } from "next/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { hanzi, masteryStates, words } from "@/db/schema";
import t2sChars from "@/content/t2s-chars.json";
import { isAuthError, requireUser } from "@/lib/auth";
import { analyzeText } from "@/lib/analyzer";

const analyzeSchema = z.object({
  text: z.string().min(1).max(25_000),
});

const T2S_CHARS = new Map<string, string>(
  Object.entries((t2sChars as { map: Record<string, string> }).map),
);

/**
 * Dictionary lookups use simplified forms. Traditional input is normalized
 * through the build-time t2s-chars map before segmentation; the response keeps
 * the original characters in each segment's `text`.
 */
export async function POST(request: Request) {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const parsed = analyzeSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "text must be between 1 and 25,000 characters" },
      { status: 400 },
    );
  }

  const [wordRows, hanziRows, wordMastery, hanziMastery] = await Promise.all([
    db
      .select({
        id: words.id,
        simplified: words.simplified,
        pinyinMarked: words.pinyinMarked,
        definitions: words.definitions,
        hskLevel: words.hskLevel,
      })
      .from(words)
      .where(isNull(words.ownerUserId)),
    db
      .select({
        id: hanzi.id,
        char: hanzi.char,
        readings: hanzi.readings,
        meanings: hanzi.meanings,
        hskMinLevel: hanzi.hskMinLevel,
      })
      .from(hanzi),
    db
      .select({
        termId: masteryStates.termId,
        level: sql<number>`min(${masteryStates.level})::int`,
      })
      .from(masteryStates)
      .where(
        and(
          eq(masteryStates.userId, user.id),
          eq(masteryStates.termType, "word"),
        ),
      )
      .groupBy(masteryStates.termId),
    db
      .select({
        termId: masteryStates.termId,
        level: sql<number>`min(${masteryStates.level})::int`,
      })
      .from(masteryStates)
      .where(
        and(
          eq(masteryStates.userId, user.id),
          eq(masteryStates.termType, "hanzi"),
        ),
      )
      .groupBy(masteryStates.termId),
  ]);

  const wordLevels = new Map(
    wordMastery.map((row) => [row.termId, Number(row.level)]),
  );
  const hanziLevels = new Map(
    hanziMastery.map((row) => [row.termId, Number(row.level)]),
  );

  const analysis = analyzeText(
    parsed.data.text,
    wordRows.map((row) => ({
      ...row,
      mastery: wordLevels.get(row.id) ?? null,
    })),
    hanziRows.map((row) => ({
      ...row,
      mastery: hanziLevels.get(row.id) ?? null,
    })),
    T2S_CHARS,
  );

  return NextResponse.json(analysis);
}
