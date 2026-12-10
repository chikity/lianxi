import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import {
  masteryStates,
  questionLogs,
  quizSessions,
  schedules,
} from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { parseQuestionQueue } from "@/lib/quiz/questions";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  sessionId: z.coerce.number().int().positive(),
});

function questionKey(termType: string, termId: number, vector: string): string {
  return `${termType}|${termId}|${vector}`;
}

/**
 * Device-local offline download: the FULL queue snapshot (including the
 * server-only correctOptionId) for one owned active session, plus each
 * question's current mastery level. The prefetcher stores this in IndexedDB;
 * it is never exposed to other users or devices.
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

  const parsed = querySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams.entries()),
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid sessionId" }, { status: 400 });
  }

  const [session] = await db
    .select({
      id: quizSessions.id,
      queue: quizSessions.queue,
      status: quizSessions.status,
      scheduleId: quizSessions.scheduleId,
      scheduleName: schedules.name,
    })
    .from(quizSessions)
    .innerJoin(schedules, eq(schedules.id, quizSessions.scheduleId))
    .where(
      and(
        eq(quizSessions.id, parsed.data.sessionId),
        eq(quizSessions.userId, user.id),
        eq(schedules.userId, user.id),
      ),
    )
    .limit(1);

  if (!session) {
    return NextResponse.json({ error: "session not found" }, { status: 404 });
  }
  if (session.status !== "active") {
    return NextResponse.json({ error: "session not active" }, { status: 409 });
  }

  const queue = parseQuestionQueue(session.queue);

  const [correctLogs, masteryRows] = await Promise.all([
    db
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
      ),
    db
      .select({
        termType: masteryStates.termType,
        termId: masteryStates.termId,
        vector: masteryStates.vector,
        level: sql<number>`min(${masteryStates.level})::int`,
      })
      .from(masteryStates)
      .where(eq(masteryStates.userId, user.id))
      .groupBy(
        masteryStates.termType,
        masteryStates.termId,
        masteryStates.vector,
      ),
  ]);

  const doneKeys = new Set(
    correctLogs.map((log) => questionKey(log.termType, log.termId, log.vector)),
  );
  const levels = new Map(
    masteryRows.map((row) => [
      questionKey(row.termType, row.termId, row.vector),
      Number(row.level),
    ]),
  );

  const remaining = queue
    .filter(
      (question) =>
        !doneKeys.has(
          questionKey(question.termType, question.termId, question.vector),
        ),
    )
    .map((question) => ({
      ...question,
      done: false,
      masteryLevel:
        levels.get(
          questionKey(question.termType, question.termId, question.vector),
        ) ?? null,
    }));

  return NextResponse.json({
    sessionId: session.id,
    scheduleId: session.scheduleId,
    scheduleName: session.scheduleName,
    total: queue.length,
    doneCount: queue.length - remaining.length,
    questions: remaining,
  });
}
