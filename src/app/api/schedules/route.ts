import { NextResponse } from "next/server";
import { and, asc, eq, gte, inArray, lt, lte, sql } from "drizzle-orm";

import { db } from "@/db";
import { masteryStates, scheduleTerms, schedules } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { utcDayKey } from "@/lib/dailies";
import { holidayDaysOf } from "@/lib/quiz/holidays";
import { countIntroducedToday, startOfTodayUtc } from "@/lib/quiz/mastery";
import { pileSettingsOf } from "@/lib/quiz/pile-settings";
import { isFrozen } from "@/lib/schedule-settings";
import type { TermType } from "@/lib/quiz/questions";

export const dynamic = "force-dynamic";

const FORECAST_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

function asTermType(value: string): TermType | null {
  return value === "word" || value === "hanzi" || value === "sentence"
    ? value
    : null;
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
  const todayStart = startOfTodayUtc(now);
  const forecastDates = Array.from({ length: FORECAST_DAYS }, (_, index) =>
    utcDayKey(new Date(todayStart.getTime() + index * DAY_MS)),
  );

  const rows = await db
    .select()
    .from(schedules)
    .where(eq(schedules.userId, user.id))
    .orderBy(asc(schedules.id));

  const result: {
    id: number;
    name: string;
    termType: string;
    dueCount: number;
    newAvailable: number;
    frozen: boolean;
    holidayDays: string[];
    quizSize: number;
    newPerQuiz: number;
    maxNewPerDay: number;
    newTermOrder: "list" | "random" | "reverse";
    mixInMax: number;
    pace: "relaxed" | "normal" | "review_only";
    reviewsFirst: boolean;
    forecast: { date: string; count: number }[];
  }[] = [];

  for (const schedule of rows) {
    const termType = asTermType(schedule.termType);
    const pile = pileSettingsOf(schedule.settings);
    const vectors = Array.isArray(schedule.settings?.vectors)
      ? schedule.settings.vectors
      : [];

    if (!termType) {
      result.push({
        id: schedule.id,
        name: schedule.name,
        termType: schedule.termType,
        dueCount: 0,
        newAvailable: 0,
        frozen: isFrozen(schedule.settings),
        holidayDays: holidayDaysOf(schedule.settings),
        quizSize: pile.quizSize,
        newPerQuiz: pile.newPerQuiz,
        maxNewPerDay: pile.maxNewPerDay,
        newTermOrder: pile.newTermOrder,
        mixInMax: pile.mixInMax,
        pace: pile.pace,
        reviewsFirst: pile.reviewsFirst,
        forecast: forecastDates.map((date) => ({ date, count: 0 })),
      });
      continue;
    }

    let dueCount = 0;
    if (vectors.length > 0) {
      const [due] = await db
        .select({ count: sql<number>`count(*)::int` })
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
        );
      dueCount = Number(due?.count ?? 0);
    }

    let forecastCounts = new Map<string, number>();
    if (vectors.length > 0) {
      const forecastRows = await db
        .select({
          day: sql<string>`to_char((${masteryStates.dueAt} AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')`,
          count: sql<number>`count(*)::int`,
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
            gte(masteryStates.dueAt, todayStart),
            lt(
              masteryStates.dueAt,
              new Date(todayStart.getTime() + FORECAST_DAYS * DAY_MS),
            ),
          ),
        )
        .groupBy(sql`1`);
      forecastCounts = new Map(
        forecastRows.map((row) => [row.day, Number(row.count)]),
      );
    }

    const forecast = forecastDates.map((date) => ({
      date,
      count: forecastCounts.get(date) ?? 0,
    }));

    const terms = await db
      .select({ termId: scheduleTerms.termId })
      .from(scheduleTerms)
      .where(eq(scheduleTerms.scheduleId, schedule.id));

    let masteredTermIds = new Set<number>();
    if (vectors.length > 0 && terms.length > 0) {
      const mastered = await db
        .selectDistinct({ termId: masteryStates.termId })
        .from(masteryStates)
        .where(
          and(
            eq(masteryStates.userId, user.id),
            eq(masteryStates.termType, termType),
            inArray(masteryStates.vector, vectors),
            inArray(
              masteryStates.termId,
              terms.map((term) => term.termId),
            ),
          ),
        );
      masteredTermIds = new Set(mastered.map((row) => row.termId));
    }

    const unmasteredCount = terms.filter(
      (term) => !masteredTermIds.has(term.termId),
    ).length;

    const introducedToday = await countIntroducedToday(user.id, termType, now);
    const cap = Math.max(
      0,
      schedule.settings.maxNewPerDay - introducedToday,
    );

    result.push({
      id: schedule.id,
      name: schedule.name,
      termType: schedule.termType,
      dueCount,
      newAvailable: Math.min(unmasteredCount, cap),
      frozen: isFrozen(schedule.settings),
      holidayDays: holidayDaysOf(schedule.settings),
      quizSize: pile.quizSize,
      newPerQuiz: pile.newPerQuiz,
      maxNewPerDay: pile.maxNewPerDay,
      newTermOrder: pile.newTermOrder,
      mixInMax: pile.mixInMax,
      pace: pile.pace,
      reviewsFirst: pile.reviewsFirst,
      forecast,
    });
  }

  return NextResponse.json({ schedules: result });
}
