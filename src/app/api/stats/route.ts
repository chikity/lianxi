import { NextResponse } from "next/server";
import { and, eq, gte, lte, sql } from "drizzle-orm";

import { db } from "@/db";
import { questionLogs, users } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { getDailyChallenges, utcDayKey } from "@/lib/dailies";
import { startOfTodayUtc } from "@/lib/quiz/mastery";
import { levelForXp, xpForNextLevel, xpIntoLevel } from "@/lib/xp";

export const dynamic = "force-dynamic";

const HEATMAP_DAYS = 84;
const DAY_MS = 24 * 60 * 60 * 1000;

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

  return NextResponse.json({
    xp: profile.xp,
    level: levelForXp(profile.xp),
    xpIntoLevel: xpIntoLevel(profile.xp),
    xpForNextLevel: xpForNextLevel(profile.xp),
    onboardingCompleted: profile.onboardingCompletedAt !== null,
    preferTraditional: profile.preferTraditional,
    dailies,
    heatmap,
  });
}
