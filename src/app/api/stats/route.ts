import { NextResponse } from "next/server";
import { and, eq, gte, isNotNull, lte, sql } from "drizzle-orm";

import { db } from "@/db";
import { masteryStates, questionLogs, users } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { getDailyChallenges, utcDayKey } from "@/lib/dailies";
import { startOfTodayUtc } from "@/lib/quiz/mastery";
import { levelForXp, xpForNextLevel, xpIntoLevel } from "@/lib/xp";

export const dynamic = "force-dynamic";

const HEATMAP_DAYS = 84;
const DAY_MS = 24 * 60 * 60 * 1000;

type WindowKey = "today" | "thisWeek" | "lastWeek" | "allTime";

type WindowCounts = {
  questions: number;
  correct: number;
  termsStudied: number;
};

type CategoryWindowStats = WindowCounts & {
  accuracyPercent: number;
  newTerms: number;
};

type CategoryStats = Record<WindowKey, CategoryWindowStats>;

type WindowStats = {
  words: CategoryStats;
  hanzi: CategoryStats;
  sentences: CategoryStats;
};

function startOfUtcWeek(now: Date): Date {
  const start = startOfTodayUtc(now);
  const daysSinceMonday = (start.getUTCDay() + 6) % 7;
  return new Date(start.getTime() - daysSinceMonday * DAY_MS);
}

function zeroCounts(): WindowCounts {
  return { questions: 0, correct: 0, termsStudied: 0 };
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

  const now = new Date();

  // Award-on-read: this may add XP, so read `users.xp` afterwards.
  const dailies = await getDailyChallenges(user.id, now);

  const [profile] = await db
    .select({
      xp: users.xp,
      onboardingCompletedAt: users.onboardingCompletedAt,
      preferTraditional: users.preferTraditional,
      theme: users.theme,
    })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);

  if (!profile) {
    return NextResponse.json({ error: "user not found" }, { status: 404 });
  }

  const todayStart = startOfTodayUtc(now);
  const firstHeatmapDay = new Date(
    todayStart.getTime() - (HEATMAP_DAYS - 1) * DAY_MS,
  );

  const heatmapRows = await db
    .select({
      day: sql<string>`to_char((${questionLogs.askedAt} AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')`,
      answered: sql<number>`count(*)::int`,
      correct: sql<number>`(count(*) filter (where ${questionLogs.correct}))::int`,
    })
    .from(questionLogs)
    .where(
      and(
        eq(questionLogs.userId, user.id),
        gte(questionLogs.askedAt, firstHeatmapDay),
        lte(questionLogs.askedAt, now),
      ),
    )
    .groupBy(sql`1`);

  const heatmapByDay = new Map(
    heatmapRows.map((row) => [
      row.day,
      { answered: Number(row.answered), correct: Number(row.correct) },
    ]),
  );

  const heatmap: { date: string; answered: number; correct: number }[] = [];
  for (let i = 0; i < HEATMAP_DAYS; i += 1) {
    const date = new Date(firstHeatmapDay.getTime() + i * DAY_MS);
    const key = utcDayKey(date);
    const counts = heatmapByDay.get(key);
    heatmap.push({
      date: key,
      answered: counts?.answered ?? 0,
      correct: counts?.correct ?? 0,
    });
  }

  // Windowed category stats. Two grouped queries (question_logs and
  // mastery_states), each computing all four UTC windows with FILTER, so there
  // is no per-category/per-window N+1.
  const tomorrowStart = new Date(todayStart.getTime() + DAY_MS);
  const thisWeekStart = startOfUtcWeek(now);
  const nextWeekStart = new Date(thisWeekStart.getTime() + 7 * DAY_MS);
  const lastWeekStart = new Date(thisWeekStart.getTime() - 7 * DAY_MS);

  const askWindow = (start: Date, end: Date) =>
    sql`${questionLogs.askedAt} >= ${start} and ${questionLogs.askedAt} < ${end}`;
  const askedIn = (start: Date, end: Date) =>
    sql<number>`(count(*) filter (where ${askWindow(start, end)}))::int`;
  const correctIn = (start: Date, end: Date) =>
    sql<number>`(count(*) filter (where ${askWindow(start, end)} and ${questionLogs.correct}))::int`;
  const logTermsIn = (start: Date, end: Date) =>
    sql<number>`(count(distinct ${questionLogs.termId}) filter (where ${askWindow(start, end)}))::int`;

  const logRows = await db
    .select({
      termType: questionLogs.termType,
      todayQuestions: askedIn(todayStart, tomorrowStart),
      todayCorrect: correctIn(todayStart, tomorrowStart),
      todayTerms: logTermsIn(todayStart, tomorrowStart),
      weekQuestions: askedIn(thisWeekStart, nextWeekStart),
      weekCorrect: correctIn(thisWeekStart, nextWeekStart),
      weekTerms: logTermsIn(thisWeekStart, nextWeekStart),
      lastQuestions: askedIn(lastWeekStart, thisWeekStart),
      lastCorrect: correctIn(lastWeekStart, thisWeekStart),
      lastTerms: logTermsIn(lastWeekStart, thisWeekStart),
      allQuestions: sql<number>`count(*)::int`,
      allCorrect: sql<number>`(count(*) filter (where ${questionLogs.correct}))::int`,
      allTerms: sql<number>`count(distinct ${questionLogs.termId})::int`,
    })
    .from(questionLogs)
    .where(eq(questionLogs.userId, user.id))
    .groupBy(questionLogs.termType);

  const newWindow = (start: Date, end: Date) =>
    sql<number>`(count(distinct ${masteryStates.termId}) filter (where ${masteryStates.introducedAt} >= ${start} and ${masteryStates.introducedAt} < ${end}))::int`;

  const newRows = await db
    .select({
      termType: masteryStates.termType,
      today: newWindow(todayStart, tomorrowStart),
      thisWeek: newWindow(thisWeekStart, nextWeekStart),
      lastWeek: newWindow(lastWeekStart, thisWeekStart),
      allTime: sql<number>`count(distinct ${masteryStates.termId})::int`,
    })
    .from(masteryStates)
    .where(
      and(
        eq(masteryStates.userId, user.id),
        isNotNull(masteryStates.introducedAt),
      ),
    )
    .groupBy(masteryStates.termType);

  const logStatsByType = new Map<string, Record<WindowKey, WindowCounts>>();
  for (const row of logRows) {
    logStatsByType.set(row.termType, {
      today: {
        questions: Number(row.todayQuestions),
        correct: Number(row.todayCorrect),
        termsStudied: Number(row.todayTerms),
      },
      thisWeek: {
        questions: Number(row.weekQuestions),
        correct: Number(row.weekCorrect),
        termsStudied: Number(row.weekTerms),
      },
      lastWeek: {
        questions: Number(row.lastQuestions),
        correct: Number(row.lastCorrect),
        termsStudied: Number(row.lastTerms),
      },
      allTime: {
        questions: Number(row.allQuestions),
        correct: Number(row.allCorrect),
        termsStudied: Number(row.allTerms),
      },
    });
  }

  const newStatsByType = new Map<string, Record<WindowKey, number>>();
  for (const row of newRows) {
    newStatsByType.set(row.termType, {
      today: Number(row.today),
      thisWeek: Number(row.thisWeek),
      lastWeek: Number(row.lastWeek),
      allTime: Number(row.allTime),
    });
  }

  const categoryStats = (termType: "word" | "hanzi" | "sentence"): CategoryStats => {
    const logs = logStatsByType.get(termType);
    const news = newStatsByType.get(termType);

    const forWindow = (window: WindowKey): CategoryWindowStats => {
      const counts = logs?.[window] ?? zeroCounts();
      return {
        ...counts,
        accuracyPercent:
          counts.questions > 0
            ? Math.round((counts.correct / counts.questions) * 100)
            : 0,
        newTerms: news?.[window] ?? 0,
      };
    };

    return {
      today: forWindow("today"),
      thisWeek: forWindow("thisWeek"),
      lastWeek: forWindow("lastWeek"),
      allTime: forWindow("allTime"),
    };
  };

  const windowStats: WindowStats = {
    words: categoryStats("word"),
    hanzi: categoryStats("hanzi"),
    sentences: categoryStats("sentence"),
  };

  return NextResponse.json({
    xp: profile.xp,
    level: levelForXp(profile.xp),
    xpIntoLevel: xpIntoLevel(profile.xp),
    xpForNextLevel: xpForNextLevel(profile.xp),
    onboardingCompleted: profile.onboardingCompletedAt !== null,
    preferTraditional: profile.preferTraditional,
    theme:
      profile.theme === "light" || profile.theme === "dark"
        ? profile.theme
        : "system",
    dailies,
    heatmap,
    windowStats,
  });
}
