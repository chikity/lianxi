import { NextResponse } from "next/server";
import { and, asc, eq, inArray, lte } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import {
  hanzi,
  masteryStates,
  quizSessions,
  scheduleTerms,
  schedules,
  users,
  words,
} from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { countIntroducedToday } from "@/lib/quiz/mastery";
import {
  buildQuestions,
  toPublicQuestion,
  type HanziRow,
  type TermType,
  type WordRow,
} from "@/lib/quiz/questions";
import { isFrozen } from "@/lib/schedule-settings";
import { buildQueue } from "@/lib/srs";

const startSchema = z.object({
  scheduleId: z.number().int().positive(),
});

function asTermType(value: string): TermType | null {
  return value === "word" || value === "hanzi" || value === "sentence"
    ? value
    : null;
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

  const parsed = startSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid scheduleId" },
      { status: 400 },
    );
  }

  const [schedule] = await db
    .select()
    .from(schedules)
    .where(
      and(
        eq(schedules.id, parsed.data.scheduleId),
        eq(schedules.userId, user.id),
      ),
    )
    .limit(1);

  if (!schedule) {
    return NextResponse.json({ error: "schedule not found" }, { status: 404 });
  }

  if (isFrozen(schedule.settings)) {
    return NextResponse.json({ error: "frozen" }, { status: 409 });
  }

  const termType = asTermType(schedule.termType);
  if (!termType) {
    return NextResponse.json(
      { error: "unsupported schedule term type" },
      { status: 400 },
    );
  }

  const settings = schedule.settings;
  const vectors = Array.isArray(settings?.vectors) ? settings.vectors : [];
  const primaryVector = vectors[0];
  const now = new Date();

  const [prefs] = await db
    .select({ preferTraditional: users.preferTraditional })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);
  const preferTraditional = prefs?.preferTraditional ?? false;

  // Reviews: mastery rows due now, restricted to terms of THIS schedule.
  const dueRows =
    vectors.length === 0
      ? []
      : await db
          .select({
            termId: masteryStates.termId,
            vector: masteryStates.vector,
            level: masteryStates.level,
            dueAt: masteryStates.dueAt,
          })
          .from(masteryStates)
          .innerJoin(
            scheduleTerms,
            and(
              eq(scheduleTerms.scheduleId, schedule.id),
              eq(scheduleTerms.termId, masteryStates.termId),
            ),
          )
          .where(
            and(
              eq(masteryStates.userId, user.id),
              eq(masteryStates.termType, termType),
              inArray(masteryStates.vector, vectors),
              lte(masteryStates.dueAt, now),
            ),
          )
          .orderBy(asc(masteryStates.dueAt));

  const termRows = await db
    .select({
      termId: scheduleTerms.termId,
      position: scheduleTerms.position,
    })
    .from(scheduleTerms)
    .where(eq(scheduleTerms.scheduleId, schedule.id))
    .orderBy(asc(scheduleTerms.position), asc(scheduleTerms.id));

  const scheduleTermIds = termRows.map((row) => row.termId);

  let masteredTermIds = new Set<number>();
  if (vectors.length > 0 && scheduleTermIds.length > 0) {
    const mastered = await db
      .selectDistinct({ termId: masteryStates.termId })
      .from(masteryStates)
      .where(
        and(
          eq(masteryStates.userId, user.id),
          eq(masteryStates.termType, termType),
          inArray(masteryStates.vector, vectors),
          inArray(masteryStates.termId, scheduleTermIds),
        ),
      );
    masteredTermIds = new Set(mastered.map((row) => row.termId));
  }

  const newIntroducedToday = await countIntroducedToday(
    user.id,
    termType,
    now,
  );

  // M1 simplification: only the primary vector is introduced for new terms.
  // Other vectors' mastery rows are created later, when a review of that
  // vector is answered (reconciliation lane revisits this).
  const newTerms =
    !primaryVector
      ? []
      : termRows
          .filter((row) => !masteredTermIds.has(row.termId))
          .map((row) => ({ termId: row.termId, vector: primaryVector }));

  const queue = buildQueue({
    due: dueRows.map((row) => ({
      termId: row.termId,
      vector: row.vector,
      level: row.level,
      dueAt: row.dueAt,
    })),
    newTerms,
    settings: {
      quizSize: settings.quizSize,
      newPerQuiz: settings.newPerQuiz,
      maxNewPerDay: settings.maxNewPerDay,
      pace: settings.pace,
      reviewsFirst: settings.reviewsFirst,
    },
    newIntroducedToday,
  });

  // Fetch content for queue terms plus the rest of the schedule (distractors).
  let wordPool: WordRow[] = [];
  let hanziPool: HanziRow[] = [];
  if (queue.length > 0 && scheduleTermIds.length > 0) {
    if (termType === "word") {
      wordPool = await db
        .select()
        .from(words)
        .where(inArray(words.id, scheduleTermIds));
    } else if (termType === "hanzi") {
      hanziPool = await db
        .select()
        .from(hanzi)
        .where(inArray(hanzi.id, scheduleTermIds));
    }
    // "sentence" loads its own batched content inside buildQuestions.
  }

  const wordsById = new Map<number, WordRow>(
    wordPool.map((row) => [row.id, row]),
  );
  const hanziById = new Map<number, HanziRow>(
    hanziPool.map((row) => [row.id, row]),
  );

  const questions = await buildQuestions({
    termType,
    queue,
    userId: user.id,
    preferTraditional,
    wordsById,
    hanziById,
    wordPool,
    hanziPool,
  });

  const [session] = await db
    .insert(quizSessions)
    .values({
      userId: user.id,
      scheduleId: schedule.id,
      // jsonb column is typed unknown[]; the snapshot array is our queue.
      queue: questions,
      status: "active",
    })
    .returning({ id: quizSessions.id });

  if (!session) {
    return NextResponse.json(
      { error: "could not create quiz session" },
      { status: 500 },
    );
  }

  return NextResponse.json({
    sessionId: session.id,
    questions: questions.map(toPublicQuestion),
  });
}
