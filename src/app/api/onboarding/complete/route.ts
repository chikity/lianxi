import { NextResponse } from "next/server";
import { and, asc, eq, lt, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import {
  masteryStates,
  scheduleTerms,
  schedules,
  users,
  words,
} from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { loadDueHistogram } from "@/lib/quiz/mastery";
import { MASTERY_INTERVAL_DAYS, idealDueDate, pickDueDate } from "@/lib/srs";

const onboardingSchema = z.object({
  persona: z.enum(["fresh", "some", "place"]),
  pace: z.enum(["relaxed", "normal", "review_only"]),
  placedLevel: z.number().int().min(1).optional(),
});

const PLACEMENT_LEVEL = 6;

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

  const parsed = onboardingSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid onboarding payload" },
      { status: 400 },
    );
  }

  // `persona` is validated for the wizard contract; pace is what persists.
  const { pace, placedLevel } = parsed.data;
  const now = new Date();

  if (placedLevel !== undefined) {
    const [maxRow] = await db
      .select({ maxLevel: sql<number | null>`max(${words.hskLevel})` })
      .from(words);
    if (maxRow?.maxLevel == null || placedLevel > maxRow.maxLevel) {
      return NextResponse.json(
        { error: "invalid placedLevel" },
        { status: 400 },
      );
    }
  }

  // Placement "I know everything below this level": reuse bulk-mark semantics
  // (level 6, every word-schedule vector, anti-clumped due date, introducedAt
  // NULL) in one batched upsert rather than per-term API calls.
  let rows: (typeof masteryStates.$inferInsert)[] = [];
  let placementDueAt: Date | null = null;

  if (placedLevel !== undefined && placedLevel > 1) {
    const [schedule] = await db
      .select({ id: schedules.id, settings: schedules.settings })
      .from(schedules)
      .where(
        and(eq(schedules.userId, user.id), eq(schedules.termType, "word")),
      )
      .orderBy(asc(schedules.id))
      .limit(1);

    const vectors =
      schedule && Array.isArray(schedule.settings?.vectors)
        ? [...new Set(schedule.settings.vectors)]
        : [];

    if (schedule && vectors.length > 0) {
      const termRows = await db
        .select({ termId: words.id })
        .from(words)
        .innerJoin(
          scheduleTerms,
          and(
            eq(scheduleTerms.scheduleId, schedule.id),
            eq(scheduleTerms.termId, words.id),
          ),
        )
        .where(lt(words.hskLevel, placedLevel));

      const termIds = [...new Set(termRows.map((row) => row.termId))];

      if (termIds.length > 0) {
        const histogram = await loadDueHistogram(user.id, now);
        const dueAt = pickDueDate(
          idealDueDate(now, PLACEMENT_LEVEL),
          MASTERY_INTERVAL_DAYS[PLACEMENT_LEVEL] ?? 0,
          histogram,
        );
        placementDueAt = dueAt;

        rows = termIds.flatMap((termId) =>
          vectors.map((vector) => ({
            userId: user.id,
            termType: "word",
            termId,
            vector,
            level: PLACEMENT_LEVEL,
            dueAt,
            lastStudiedAt: now,
            introducedAt: null,
          })),
        );
      }
    }
  }

  await db.transaction(async (tx) => {
    await tx
      .update(schedules)
      .set({
        // jsonb merge keeps quizSize/vectors/etc. intact.
        settings: sql`${schedules.settings} || jsonb_build_object('pace', ${pace}::text)`,
      })
      .where(eq(schedules.userId, user.id));

    await tx
      .update(users)
      .set({ onboardingCompletedAt: now })
      .where(eq(users.id, user.id));

    if (rows.length > 0) {
      await tx
        .insert(masteryStates)
        .values(rows)
        .onConflictDoUpdate({
          target: [
            masteryStates.userId,
            masteryStates.termType,
            masteryStates.termId,
            masteryStates.vector,
          ],
          set: {
            level: PLACEMENT_LEVEL,
            dueAt: placementDueAt ?? now,
            lastStudiedAt: now,
            introducedAt: null,
          },
        });
    }
  });

  return NextResponse.json({ ok: true, marked: rows.length });
}
