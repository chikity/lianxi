import { and, eq, gte, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  dailyChallenges,
  masteryStates,
  questionLogs,
  users,
} from "@/db/schema";
import { startOfTodayUtc } from "@/lib/quiz/mastery";

/** UTC day key, `YYYY-MM-DD`. */
export function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export const DAILY_CHALLENGES = [
  { kind: "answers", label: "Answer 10 questions", target: 10 },
  { kind: "correct", label: "Get 8 right", target: 8 },
  { kind: "new_terms", label: "Study 5 new words", target: 5 },
] as const;

export type DailyChallengeKind = (typeof DAILY_CHALLENGES)[number]["kind"];

export type DailyProgress = {
  kind: DailyChallengeKind;
  label: string;
  target: number;
  progress: number;
  done: boolean;
  xpAwarded: boolean;
};

const AWARD_XP = 20;

async function countAnswers(userId: number, dayStart: Date): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(questionLogs)
    .where(
      and(
        eq(questionLogs.userId, userId),
        gte(questionLogs.askedAt, dayStart),
      ),
    );
  return Number(row?.count ?? 0);
}

async function countCorrect(userId: number, dayStart: Date): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(questionLogs)
    .where(
      and(
        eq(questionLogs.userId, userId),
        gte(questionLogs.askedAt, dayStart),
        eq(questionLogs.correct, true),
      ),
    );
  return Number(row?.count ?? 0);
}

async function countNewTerms(userId: number, dayStart: Date): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(masteryStates)
    .where(
      and(
        eq(masteryStates.userId, userId),
        gte(masteryStates.introducedAt, dayStart),
      ),
    );
  return Number(row?.count ?? 0);
}

/**
 * Derive today's (UTC) challenge progress from existing tables, then award
 * any newly completed challenge exactly once.
 *
 * Award-on-read is idempotent: the unique (userId, date, kind) index plus
 * `onConflictDoNothing().returning()` means only the winning insert bumps XP,
 * even under concurrent /api/stats calls.
 */
export async function getDailyChallenges(
  userId: number,
  now: Date = new Date(),
): Promise<DailyProgress[]> {
  const dayStart = startOfTodayUtc(now);
  const dayKey = utcDayKey(now);

  const [answers, correct, newTerms] = await Promise.all([
    countAnswers(userId, dayStart),
    countCorrect(userId, dayStart),
    countNewTerms(userId, dayStart),
  ]);

  const progressByKind: Record<DailyChallengeKind, number> = {
    answers,
    correct,
    new_terms: newTerms,
  };

  const awardedKinds = await db.transaction(async (tx) => {
    const existing = await tx
      .select({ kind: dailyChallenges.kind })
      .from(dailyChallenges)
      .where(
        and(
          eq(dailyChallenges.userId, userId),
          eq(dailyChallenges.date, dayKey),
        ),
      );
    const awarded = new Set<string>(existing.map((row) => row.kind));

    for (const challenge of DAILY_CHALLENGES) {
      if (awarded.has(challenge.kind)) continue;
      if (progressByKind[challenge.kind] < challenge.target) continue;

      const inserted = await tx
        .insert(dailyChallenges)
        .values({
          userId,
          date: dayKey,
          kind: challenge.kind,
          xpAwarded: true,
        })
        .onConflictDoNothing()
        .returning({ id: dailyChallenges.id });

      if (inserted.length > 0) {
        await tx
          .update(users)
          .set({ xp: sql`${users.xp} + ${AWARD_XP}` })
          .where(eq(users.id, userId));
      }
      // A no-op conflict means another request created the row: it is awarded.
      awarded.add(challenge.kind);
    }

    return awarded;
  });

  return DAILY_CHALLENGES.map((challenge) => {
    const progress = progressByKind[challenge.kind];
    return {
      kind: challenge.kind,
      label: challenge.label,
      target: challenge.target,
      progress,
      done: progress >= challenge.target,
      xpAwarded: awardedKinds.has(challenge.kind),
    };
  });
}
