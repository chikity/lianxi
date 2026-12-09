import { NextResponse } from "next/server";
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";

import { db } from "@/db";
import { masteryStates, scheduleTerms, schedules } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { countIntroducedToday } from "@/lib/quiz/mastery";
import type { TermType } from "@/lib/quiz/questions";

export const dynamic = "force-dynamic";

function asTermType(value: string): TermType | null {
  return value === "word" || value === "hanzi" ? value : null;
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
  }[] = [];

  for (const schedule of rows) {
    const termType = asTermType(schedule.termType);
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
    });
  }

  return NextResponse.json({ schedules: result });
}
