import { NextResponse } from "next/server";
import { and, asc, eq, isNull, or } from "drizzle-orm";

import { db } from "@/db";
import { masteryStates, words } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { loadExampleSentencesForWords } from "@/lib/quiz/sentences";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  const { id: rawId } = await context.params;
  const id = Number(rawId);
  if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: "word not found" }, { status: 404 });
  }

  const [word] = await db
    .select()
    .from(words)
    .where(
      and(
        eq(words.id, id),
        or(isNull(words.ownerUserId), eq(words.ownerUserId, user.id)),
      ),
    )
    .limit(1);

  if (!word) {
    return NextResponse.json({ error: "word not found" }, { status: 404 });
  }

  const mastery = await db
    .select({
      vector: masteryStates.vector,
      level: masteryStates.level,
      dueAt: masteryStates.dueAt,
      correctCount: masteryStates.correctCount,
      wrongCount: masteryStates.wrongCount,
    })
    .from(masteryStates)
    .where(
      and(
        eq(masteryStates.userId, user.id),
        eq(masteryStates.termType, "word"),
        eq(masteryStates.termId, id),
      ),
    )
    .orderBy(asc(masteryStates.vector));

  const examples = await loadExampleSentencesForWords(user.id, [word.id], 3);
  const sentences = examples.get(word.id) ?? [];

  return NextResponse.json({ ...word, mastery, sentences });
}
