import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import {
  and,
  asc,
  eq,
  inArray,
  isNull,
  lte,
  notInArray,
  or,
} from "drizzle-orm";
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
import { pileSettingsOf } from "@/lib/quiz/pile-settings";
import {
  buildQuestions,
  toPublicQuestion,
  type HanziRow,
  type TermType,
  type WordRow,
} from "@/lib/quiz/questions";
import { isFrozen } from "@/lib/schedule-settings";
import { buildQueue, type DueTerm } from "@/lib/srs";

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
  const pile = pileSettingsOf(settings);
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

  // New terms enter the queue with the primary vector; buildQuestions swaps
  // in a seeded per-question vector from settings.vectors. Reviews keep the
  // vector owned by their mastery row.
  const newTerms =
    !primaryVector
      ? []
      : termRows
          .filter((row) => !masteredTermIds.has(row.termId))
          .map((row) => ({ termId: row.termId, vector: primaryVector }));

  // Borrow due reviews from the user's OTHER schedules. Same term type so the
  // existing question builder can render them; exclude terms in this pile;
  // level asc, dueAt asc; dedupe (term, vector); cap at mixInMax.
  const mixInDue: DueTerm[] = [];
  if (pile.mixInMax > 0) {
    const otherSchedules = await db
      .select({ id: schedules.id, termType: schedules.termType })
      .from(schedules)
      .where(eq(schedules.userId, user.id));
    const otherIds = otherSchedules
      .filter(
        (row) => row.id !== schedule.id && row.termType === schedule.termType,
      )
      .map((row) => row.id);

    if (otherIds.length > 0) {
      const conditions = [
        eq(masteryStates.userId, user.id),
        eq(masteryStates.termType, termType),
        lte(masteryStates.dueAt, now),
        inArray(scheduleTerms.scheduleId, otherIds),
      ];
      if (scheduleTermIds.length > 0) {
        conditions.push(notInArray(masteryStates.termId, scheduleTermIds));
      }

      const rows = await db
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
            eq(scheduleTerms.termId, masteryStates.termId),
            inArray(scheduleTerms.scheduleId, otherIds),
          ),
        )
        .where(and(...conditions))
        .orderBy(asc(masteryStates.level), asc(masteryStates.dueAt));

      const seen = new Set<string>();
      for (const row of rows) {
        const key = `${row.termId}\u0000${row.vector}`;
        if (seen.has(key)) continue;
        seen.add(key);
        mixInDue.push(row);
        if (mixInDue.length >= pile.mixInMax) break;
      }
    }
  }

  // One seed per session: random new-term order uses it when configured, and
  // every new-term question derives its vector from seed + queue index.
  const seed = randomInt(0, 2 ** 31 - 1);

  const queue = buildQueue({
    due: dueRows.map((row) => ({
      termId: row.termId,
      vector: row.vector,
      level: row.level,
      dueAt: row.dueAt,
    })),
    newTerms,
    settings: {
      quizSize: pile.quizSize,
      newPerQuiz: pile.newPerQuiz,
      maxNewPerDay: pile.maxNewPerDay,
      pace: pile.pace,
      reviewsFirst: pile.reviewsFirst,
      newTermOrder: pile.newTermOrder,
      mixInMax: pile.mixInMax,
    },
    newIntroducedToday,
    mixInDue,
    seed,
  });

  // Fetch content for queue terms (including borrowed mix-ins) plus the rest
  // of this schedule (distractors).
  const contentTermIds = [
    ...new Set([
      ...scheduleTermIds,
      ...queue.map((item) => item.termId),
    ]),
  ];
  let wordPool: WordRow[] = [];
  let hanziPool: HanziRow[] = [];
  if (queue.length > 0 && contentTermIds.length > 0) {
    if (termType === "word") {
      wordPool = await db
        .select()
        .from(words)
        .where(
          and(
            inArray(words.id, contentTermIds),
            or(
              isNull(words.ownerUserId),
              eq(words.ownerUserId, user.id),
            ),
          ),
        );
    } else if (termType === "hanzi") {
      hanziPool = await db
        .select()
        .from(hanzi)
        .where(inArray(hanzi.id, contentTermIds));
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
    vectors,
    seed,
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
