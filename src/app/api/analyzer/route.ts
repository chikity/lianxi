import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { hanzi, masteryStates, words } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { analyzeText } from "@/lib/analyzer";

const analyzeSchema = z.object({
  text: z.string().min(1).max(25_000),
});

/** Simplified-only v1: dictionary lookups use words.simplified. */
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
      .from(words),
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
  );

  return NextResponse.json(analysis);
}
