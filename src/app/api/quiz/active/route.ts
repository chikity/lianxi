import { NextResponse } from "next/server";
import { and, asc, desc, eq, gte, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { questionLogs, quizSessions } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { parseQuestionQueue, toPublicQuestion } from "@/lib/quiz/questions";

export const dynamic = "force-dynamic";

const ACTIVE_WINDOW_MS = 12 * 60 * 60 * 1000;

const querySchema = z.object({
  scheduleId: z.coerce.number().int().positive(),
});

function questionKey(termType: string, termId: number, vector: string): string {
  return `${termType}|${termId}|${vector}`;
}

/**
 * Resume an in-progress round for (user, schedule).
 *
 * A question is DONE iff this session has at least one correct question_log for
 * its (termType, termId, vector). Unanswered and wrong-so-far questions return.
 *
 * Note: the client's "3 strikes, set aside" state is not persisted, so a
 * set-aside card looks like any other wrong-so-far question and will reappear
 * on resume. This is accepted (the log only knows correct/incorrect).
 */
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
  const parsed = querySchema.safeParse(
    Object.fromEntries(url.searchParams.entries()),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid scheduleId" },
      { status: 400 },
    );
  }

  const scheduleId = parsed.data.scheduleId;
  const now = new Date();
  const cutoff = new Date(now.getTime() - ACTIVE_WINDOW_MS);

  // Stale active rounds (>12h) are abandoned and never resumed.
  await db
    .update(quizSessions)
    .set({ status: "abandoned" })
    .where(
      and(
        eq(quizSessions.userId, user.id),
        eq(quizSessions.scheduleId, scheduleId),
        eq(quizSessions.status, "active"),
        lt(quizSessions.createdAt, cutoff),
      ),
    );

  const [session] = await db
    .select({
      id: quizSessions.id,
      queue: quizSessions.queue,
    })
    .from(quizSessions)
    .where(
      and(
        eq(quizSessions.userId, user.id),
        eq(quizSessions.scheduleId, scheduleId),
        eq(quizSessions.status, "active"),
        gte(quizSessions.createdAt, cutoff),
      ),
    )
    .orderBy(desc(quizSessions.createdAt), desc(quizSessions.id))
    .limit(1);

  if (!session) {
    return NextResponse.json({ active: false });
  }

  // Keep exactly one adoptable active round per (user, schedule): older stale
  // duplicates inside the 12h window are abandoned too.
  await db
    .update(quizSessions)
    .set({ status: "abandoned" })
    .where(
      and(
        eq(quizSessions.userId, user.id),
        eq(quizSessions.scheduleId, scheduleId),
        eq(quizSessions.status, "active"),
        ne(quizSessions.id, session.id),
      ),
    );

  const queue = parseQuestionQueue(session.queue);

  const correctLogs = await db
    .select({
      termType: questionLogs.termType,
      termId: questionLogs.termId,
      vector: questionLogs.vector,
    })
    .from(questionLogs)
    .where(
      and(
        eq(questionLogs.sessionId, session.id),
        eq(questionLogs.userId, user.id),
        eq(questionLogs.correct, true),
      ),
    );

  const [totalRow] = await db
    .select({ totalAnswered: sql<number>`count(*)::int` })
    .from(questionLogs)
    .where(
      and(
        eq(questionLogs.sessionId, session.id),
        eq(questionLogs.userId, user.id),
      ),
    );

  // Earliest log per (term, vector): the first attempt for that question.
  const firstAttemptLogs = await db
    .selectDistinctOn(
      [questionLogs.termType, questionLogs.termId, questionLogs.vector],
      { correct: questionLogs.correct },
    )
    .from(questionLogs)
    .where(
      and(
        eq(questionLogs.sessionId, session.id),
        eq(questionLogs.userId, user.id),
      ),
    )
    .orderBy(
      asc(questionLogs.termType),
      asc(questionLogs.termId),
      asc(questionLogs.vector),
      asc(questionLogs.id),
    );

  const stats = {
    totalAnswered: Number(totalRow?.totalAnswered ?? 0),
    firstAttempts: firstAttemptLogs.length,
    firstTryCorrect: firstAttemptLogs.filter((log) => log.correct).length,
  };

  const doneKeys = new Set(
    correctLogs.map((log) => questionKey(log.termType, log.termId, log.vector)),
  );

  const remaining = queue.filter(
    (question) =>
      !doneKeys.has(
        questionKey(question.termType, question.termId, question.vector),
      ),
  );

  return NextResponse.json({
    active: true,
    sessionId: session.id,
    doneCount: queue.length - remaining.length,
    total: queue.length,
    stats,
    questions: remaining.map(toPublicQuestion),
  });
}
