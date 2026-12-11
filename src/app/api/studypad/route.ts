import { NextResponse } from "next/server";
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { hanzi, masteryStates, studyPad, words } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";

const toggleSchema = z.object({
  termId: z.number().int().positive(),
  termType: z.enum(["word", "hanzi"]),
});

async function masteryMaps(userId: number, wordIds: number[], hanziIds: number[]) {
  const [wordRows, hanziRows] = await Promise.all([
    wordIds.length === 0
      ? []
      : db
          .select({
            termId: masteryStates.termId,
            level: sql<number>`min(${masteryStates.level})::int`,
          })
          .from(masteryStates)
          .where(
            and(
              eq(masteryStates.userId, userId),
              eq(masteryStates.termType, "word"),
              inArray(masteryStates.termId, wordIds),
            ),
          )
          .groupBy(masteryStates.termId),
    hanziIds.length === 0
      ? []
      : db
          .select({
            termId: masteryStates.termId,
            level: sql<number>`min(${masteryStates.level})::int`,
          })
          .from(masteryStates)
          .where(
            and(
              eq(masteryStates.userId, userId),
              eq(masteryStates.termType, "hanzi"),
              inArray(masteryStates.termId, hanziIds),
            ),
          )
          .groupBy(masteryStates.termId),
  ]);

  return {
    words: new Map(wordRows.map((row) => [row.termId, Number(row.level)])),
    hanzi: new Map(hanziRows.map((row) => [row.termId, Number(row.level)])),
  };
}

export async function GET() {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  const padRows = await db
    .select({
      termType: studyPad.termType,
      termId: studyPad.termId,
      createdAt: studyPad.createdAt,
    })
    .from(studyPad)
    .where(eq(studyPad.userId, user.id))
    .orderBy(desc(studyPad.createdAt), desc(studyPad.id));

  const wordIds = padRows
    .filter((row) => row.termType === "word")
    .map((row) => row.termId);
  const hanziIds = padRows
    .filter((row) => row.termType === "hanzi")
    .map((row) => row.termId);

  const [wordRows, hanziRows, levels] = await Promise.all([
    wordIds.length === 0
      ? []
      : db
          .select({
            id: words.id,
            simplified: words.simplified,
            pinyinMarked: words.pinyinMarked,
            definitions: words.definitions,
            ownerUserId: words.ownerUserId,
          })
          .from(words)
          .where(
            and(
              inArray(words.id, wordIds),
              or(
                isNull(words.ownerUserId),
                eq(words.ownerUserId, user.id),
              ),
            ),
          ),
    hanziIds.length === 0
      ? []
      : db
          .select({
            id: hanzi.id,
            char: hanzi.char,
            readings: hanzi.readings,
            meanings: hanzi.meanings,
          })
          .from(hanzi)
          .where(inArray(hanzi.id, hanziIds)),
    masteryMaps(user.id, wordIds, hanziIds),
  ]);

  const wordsById = new Map(wordRows.map((row) => [row.id, row]));
  const hanziById = new Map(hanziRows.map((row) => [row.id, row]));

  type PadItem =
    | {
        termType: "word";
        termId: number;
        simplified: string;
        pinyin: string;
        firstDef: string;
        mastery: number | null;
        ownWord: boolean;
      }
    | {
        termType: "hanzi";
        termId: number;
        char: string;
        pinyin: string;
        firstDef: string;
        mastery: number | null;
      };

  const items: PadItem[] = [];

  for (const row of padRows) {
    if (row.termType === "word") {
      const word = wordsById.get(row.termId);
      if (!word) continue;
      items.push({
        termType: "word",
        termId: row.termId,
        simplified: word.simplified,
        pinyin: word.pinyinMarked,
        firstDef: word.definitions[0] ?? "",
        mastery: levels.words.get(row.termId) ?? null,
        ownWord: word.ownerUserId !== null,
      });
      continue;
    }

    if (row.termType === "hanzi") {
      const term = hanziById.get(row.termId);
      if (!term) continue;
      items.push({
        termType: "hanzi",
        termId: row.termId,
        char: term.char,
        pinyin: term.readings[0]?.pinyinMarked ?? "",
        firstDef: term.meanings[0] ?? "",
        mastery: levels.hanzi.get(row.termId) ?? null,
      });
    }
  }

  return NextResponse.json({ items });
}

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

  const parsed = toggleSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid studypad payload" },
      { status: 400 },
    );
  }

  const { termId, termType } = parsed.data;

  const [term] =
    termType === "word"
      ? await db
          .select({ id: words.id })
          .from(words)
          .where(
            and(
              eq(words.id, termId),
              or(
                isNull(words.ownerUserId),
                eq(words.ownerUserId, user.id),
              ),
            ),
          )
          .limit(1)
      : await db
          .select({ id: hanzi.id })
          .from(hanzi)
          .where(eq(hanzi.id, termId))
          .limit(1);

  if (!term) {
    return NextResponse.json({ error: "term not found" }, { status: 404 });
  }

  const [existing] = await db
    .select({ id: studyPad.id })
    .from(studyPad)
    .where(
      and(
        eq(studyPad.userId, user.id),
        eq(studyPad.termType, termType),
        eq(studyPad.termId, termId),
      ),
    )
    .limit(1);

  if (existing) {
    await db.delete(studyPad).where(eq(studyPad.id, existing.id));
    return NextResponse.json({ inPad: false });
  }

  await db
    .insert(studyPad)
    .values({ userId: user.id, termType, termId })
    .onConflictDoNothing();

  return NextResponse.json({ inPad: true });
}

export async function DELETE() {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  await db.delete(studyPad).where(eq(studyPad.userId, user.id));
  return NextResponse.json({ ok: true });
}
