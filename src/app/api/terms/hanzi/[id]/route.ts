import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { hanzi, masteryStates } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { loadExampleSentencesForHanzi } from "@/lib/quiz/sentences";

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
    return NextResponse.json({ error: "hanzi not found" }, { status: 404 });
  }

  const [term] = await db
    .select()
    .from(hanzi)
    .where(eq(hanzi.id, id))
    .limit(1);

  if (!term) {
    return NextResponse.json({ error: "hanzi not found" }, { status: 404 });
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
        eq(masteryStates.termType, "hanzi"),
        eq(masteryStates.termId, id),
      ),
    )
    .orderBy(asc(masteryStates.vector));

  const sentences = await loadExampleSentencesForHanzi(user.id, term.char, 3);

  return NextResponse.json({ ...term, mastery, sentences });
}
