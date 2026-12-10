import { and, eq, gte, lte, sql } from "drizzle-orm";

import { db } from "@/db";
import { masteryStates, questionLogs, schedules } from "@/db/schema";
import { asStoredSettings } from "@/lib/schedule-settings";
import {
  MASTERY_INTERVAL_DAYS,
  idealDueDate,
  nextMastery,
  pickDueDate,
} from "@/lib/srs";

import type { TermType } from "./questions";

/** Window used to spread due dates away from clumped days. */
const HISTOGRAM_DAYS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

export type RecordAttemptInput = {
  userId: number;
  termType: TermType;
  termId: number;
  vector: string;
  correct: boolean;
  /** Raw learner input, stored on the question log. */
  given: string;
  answeredAt: Date;
  sessionId: number;
  /** False for a re-ask within the same quiz: log only, never touch mastery. */
  firstAttempt: boolean;
  /** UTC "YYYY-MM-DD" holidays for this schedule's pile. */
  holidayDays?: readonly string[];
};

export type RecordAttemptResult = {
  masteryBefore: number;
  masteryAfter: number;
};

/** Start of the current UTC day, used for all "today" counters. */
export function startOfTodayUtc(now: Date = new Date()): Date {
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  return start;
}

/**
 * Mastery rows introduced today (any vector) for this user + term type.
 * Drives the `maxNewPerDay` cap.
 */
export async function countIntroducedToday(
  userId: number,
  termType: TermType,
  now: Date = new Date(),
): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(masteryStates)
    .where(
      and(
        eq(masteryStates.userId, userId),
        eq(masteryStates.termType, termType),
        gte(masteryStates.introducedAt, startOfTodayUtc(now)),
      ),
    );

  return Number(row?.count ?? 0);
}

async function findMastery(
  userId: number,
  termType: TermType,
  termId: number,
  vector: string,
) {
  const rows = await db
    .select()
    .from(masteryStates)
    .where(
      and(
        eq(masteryStates.userId, userId),
        eq(masteryStates.termType, termType),
        eq(masteryStates.termId, termId),
        eq(masteryStates.vector, vector),
      ),
    )
    .limit(1);

  return rows[0] ?? null;
}

/**
 * Per-day counts of this user's mastery due dates over the next 60 days,
 * keyed `YYYY-MM-DD` (UTC). Source is the SQL `mastery_states` table, not the
 * client, so the scheduler sees the real existing load.
 */
export async function loadDueHistogram(
  userId: number,
  now: Date,
): Promise<Map<string, number>> {
  const horizon = new Date(now.getTime() + HISTOGRAM_DAYS * DAY_MS);

  const rows = await db
    .select({
      day: sql<string>`to_char((${masteryStates.dueAt} AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')`,
      count: sql<number>`count(*)::int`,
    })
    .from(masteryStates)
    .where(
      and(
        eq(masteryStates.userId, userId),
        gte(masteryStates.dueAt, now),
        lte(masteryStates.dueAt, horizon),
      ),
    )
    .groupBy(sql`1`);

  return new Map(rows.map((row) => [row.day, Number(row.count)]));
}

/**
 * Apply one answered question to the mastery-SRS state.
 *
 * - first attempt: upsert the mastery row, advance level via `nextMastery`,
 *   pick an anti-clumping due date, bump correct/wrong counters, log.
 * - repeat attempt (same quiz qid): log only; before === after === current.
 */
export async function recordAttempt(
  input: RecordAttemptInput,
): Promise<RecordAttemptResult> {
  const {
    userId,
    termType,
    termId,
    vector,
    correct,
    given,
    answeredAt,
    sessionId,
    firstAttempt,
    holidayDays,
  } = input;

  if (!firstAttempt) {
    const existing = await findMastery(userId, termType, termId, vector);
    const level = existing?.level ?? 0;

    await db.insert(questionLogs).values({
      userId,
      termType,
      termId,
      vector,
      askedAt: answeredAt,
      correct,
      given,
      masteryBefore: level,
      masteryAfter: level,
      sessionId,
    });

    return { masteryBefore: level, masteryAfter: level };
  }

  // Reviews must already have a row; new-term introductions don't yet, so
  // create one at level 0 now (introducedAt = now).
  let row = await findMastery(userId, termType, termId, vector);
  if (!row) {
    const inserted = await db
      .insert(masteryStates)
      .values({
        userId,
        termType,
        termId,
        vector,
        level: 0,
        dueAt: answeredAt,
        introducedAt: answeredAt,
        lastStudiedAt: null,
      })
      .onConflictDoNothing()
      .returning();

    row = inserted[0] ?? (await findMastery(userId, termType, termId, vector));
  }

  const masteryBefore = row?.level ?? 0;
  const newLevel = nextMastery(masteryBefore, correct);
  const dueIdeal = idealDueDate(answeredAt, newLevel);
  const intervalDays = MASTERY_INTERVAL_DAYS[newLevel] ?? 0;
  const histogram = await loadDueHistogram(userId, answeredAt);
  const dueAt = pickDueDate(
    dueIdeal,
    intervalDays,
    histogram,
    holidayDays,
  );

  if (row) {
    await db
      .update(masteryStates)
      .set({
        level: newLevel,
        dueAt,
        lastStudiedAt: answeredAt,
        introducedAt: sql`COALESCE(${masteryStates.introducedAt}, ${answeredAt})`,
        correctCount: correct
          ? sql`${masteryStates.correctCount} + 1`
          : sql`${masteryStates.correctCount}`,
        wrongCount: correct
          ? sql`${masteryStates.wrongCount}`
          : sql`${masteryStates.wrongCount} + 1`,
      })
      .where(eq(masteryStates.id, row.id));
  }

  await db.insert(questionLogs).values({
    userId,
    termType,
    termId,
    vector,
    askedAt: answeredAt,
    correct,
    given,
    masteryBefore,
    masteryAfter: newLevel,
    sessionId,
  });

  return { masteryBefore, masteryAfter: newLevel };
}

export type ActivateNextVectorInput = {
  userId: number;
  scheduleId: number;
  termType: TermType;
  termId: number;
  /** The vector that just reached level >= 2. */
  vector: string;
  now: Date;
};

/**
 * Secondary-vector activation: once a term's current vector reaches level 2,
 * introduce the immediately next vector in the schedule at level 0 (due now,
 * introduced now). Later vectors cascade naturally when their predecessor
 * reaches level 2. Existing next-vector rows are left untouched.
 */
export async function activateNextVector(
  input: ActivateNextVectorInput,
): Promise<void> {
  const [schedule] = await db
    .select({ settings: schedules.settings })
    .from(schedules)
    .where(
      and(
        eq(schedules.id, input.scheduleId),
        eq(schedules.userId, input.userId),
      ),
    )
    .limit(1);

  if (!schedule) return;

  const vectors = asStoredSettings(schedule.settings).vectors;
  if (!Array.isArray(vectors)) return;

  const index = vectors.indexOf(input.vector);
  if (index < 0) return;

  const nextVector = vectors[index + 1];
  if (!nextVector) return;

  await db
    .insert(masteryStates)
    .values({
      userId: input.userId,
      termType: input.termType,
      termId: input.termId,
      vector: nextVector,
      level: 0,
      dueAt: input.now,
      introducedAt: input.now,
      lastStudiedAt: null,
    })
    .onConflictDoNothing();
}
