import { NextResponse } from "next/server";
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import {
  hanzi,
  masteryStates,
  scheduleTerms,
  schedules,
  sentences,
  users,
  words,
  type ScheduleSettings,
} from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import {
  DEFAULT_SCHEDULE_NAMES,
  scheduleSeedNames,
} from "@/lib/bootstrap";
import { loadDueHistogram } from "@/lib/quiz/mastery";
import { MASTERY_INTERVAL_DAYS, idealDueDate, pickDueDate } from "@/lib/srs";

const onboardingSchema = z.object({
  persona: z.enum(["fresh", "some", "place"]),
  pace: z.enum(["relaxed", "normal", "review_only"]),
  placedLevel: z.number().int().min(1).optional(),
});

const PLACEMENT_LEVEL = 6;

/** New-term pacing per wizard choice — the pace label must mean its copy. */
const PACE_PRESETS: Record<
  "relaxed" | "normal" | "review_only",
  { newPerQuiz: number; maxNewPerDay: number }
> = {
  relaxed: { newPerQuiz: 3, maxNewPerDay: 15 },
  normal: { newPerQuiz: 6, maxNewPerDay: 20 },
  review_only: { newPerQuiz: 0, maxNewPerDay: 0 },
};

/** Default schedule names are the stable keys used by ensureSchedules. */
const PLACEMENT_SCHEDULES = DEFAULT_SCHEDULE_NAMES;

type PlacementSchedule = {
  id: number;
  name: string;
  settings: ScheduleSettings;
};

type PlacementMark = {
  rows: (typeof masteryStates.$inferInsert)[];
  dueAt: Date;
};

function vectorsFor(schedule: PlacementSchedule | undefined): string[] {
  return schedule && Array.isArray(schedule.settings?.vectors)
    ? [...new Set(schedule.settings.vectors)]
    : [];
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
      .from(words)
      .where(isNull(words.ownerUserId));
    if (maxRow?.maxLevel == null || placedLevel > maxRow.maxLevel) {
      return NextResponse.json(
        { error: "invalid placedLevel" },
        { status: 400 },
      );
    }
  }

  // Placement "I know everything below this level" applies across ALL piles,
  // not just the words schedule. Each target schedule is resolved by its
  // default name (the same keys ensureSchedules uses) and uses its own actual
  // settings.vectors, so the tones/hanzi/sentences piles skip lower-level
  // material too. Bulk semantics are unchanged: level 6, one anti-clumped
  // dueAt per schedule domain, lastStudiedAt = now, introducedAt = NULL, one
  // batched upsert per domain inside the transaction below.
  //
  // Judgment call: knowing the HSK1 word set implies its ~300 characters, so
  // hanzi with hsk_min_level below the placement level are marked too. This is
  // reversible per-term from the term sheet's adjust buttons.
  //
  // Response `marked` is the TOTAL row count across every domain
  // (term × vector), not just the words schedule.
  const marks: PlacementMark[] = [];

  if (placedLevel !== undefined && placedLevel > 1) {
    const userSchedules = await db
      .select({
        id: schedules.id,
        name: schedules.name,
        settings: schedules.settings,
      })
      .from(schedules)
      .where(eq(schedules.userId, user.id));

    const byName = new Map(
      userSchedules.map((schedule) => [schedule.name, schedule]),
    );

    // Alias-aware: onboarding may run against a legacy-named pile if the
    // login backfill has not renamed it yet.
    const findSchedule = (seedName: string) =>
      scheduleSeedNames(seedName)
        .map((name) => byName.get(name))
        .find((schedule) => schedule !== undefined);

    const histogram = await loadDueHistogram(user.id, now);

    const dueAtFor = () =>
      pickDueDate(
        idealDueDate(now, PLACEMENT_LEVEL),
        MASTERY_INTERVAL_DAYS[PLACEMENT_LEVEL] ?? 0,
        histogram,
      );

    const pushMark = (
      schedule: PlacementSchedule | undefined,
      termType: "word" | "hanzi" | "sentence",
      termIds: number[],
    ) => {
      const vectors = vectorsFor(schedule);
      if (!schedule || vectors.length === 0 || termIds.length === 0) return;

      const dueAt = dueAtFor();
      marks.push({
        dueAt,
        rows: termIds.flatMap((termId) =>
          vectors.map((vector) => ({
            userId: user.id,
            termType,
            termId,
            vector,
            level: PLACEMENT_LEVEL,
            dueAt,
            lastStudiedAt: now,
            introducedAt: null,
          })),
        ),
      });
    };

    async function wordTermIds(scheduleId: number): Promise<number[]> {
      const rows = await db
        .select({ termId: words.id })
        .from(words)
        .innerJoin(
          scheduleTerms,
          and(
            eq(scheduleTerms.scheduleId, scheduleId),
            eq(scheduleTerms.termId, words.id),
          ),
        )
        .where(
          and(
            lt(words.hskLevel, placedLevel as number),
            isNull(words.ownerUserId),
          ),
        );
      return [...new Set(rows.map((row) => row.termId))];
    }

    async function hanziTermIds(scheduleId: number): Promise<number[]> {
      const rows = await db
        .select({ termId: hanzi.id })
        .from(hanzi)
        .innerJoin(
          scheduleTerms,
          and(
            eq(scheduleTerms.scheduleId, scheduleId),
            eq(scheduleTerms.termId, hanzi.id),
          ),
        )
        .where(lt(hanzi.hskMinLevel, placedLevel as number));
      return [...new Set(rows.map((row) => row.termId))];
    }

    async function sentenceTermIds(scheduleId: number): Promise<number[]> {
      const rows = await db
        .select({ termId: sentences.sid })
        .from(sentences)
        .innerJoin(
          scheduleTerms,
          and(
            eq(scheduleTerms.scheduleId, scheduleId),
            eq(scheduleTerms.termId, sentences.sid),
          ),
        )
        .where(lt(sentences.hskLevel, placedLevel as number));
      return [...new Set(rows.map((row) => row.termId))];
    }

    const wordsSchedule = findSchedule(PLACEMENT_SCHEDULES.words);
    const tonesSchedule = findSchedule(PLACEMENT_SCHEDULES.tones);
    const hanziSchedule = findSchedule(PLACEMENT_SCHEDULES.hanzi);
    const sentenceSchedule = findSchedule(PLACEMENT_SCHEDULES.sentences);

    if (wordsSchedule) {
      pushMark(wordsSchedule, "word", await wordTermIds(wordsSchedule.id));
    }
    if (tonesSchedule) {
      pushMark(tonesSchedule, "word", await wordTermIds(tonesSchedule.id));
    }
    if (hanziSchedule) {
      pushMark(hanziSchedule, "hanzi", await hanziTermIds(hanziSchedule.id));
    }
    if (sentenceSchedule) {
      pushMark(
        sentenceSchedule,
        "sentence",
        await sentenceTermIds(sentenceSchedule.id),
      );
    }
  }

  const marked = marks.reduce((total, mark) => total + mark.rows.length, 0);

  await db.transaction(async (tx) => {
    await tx
      .update(schedules)
      .set({
        // jsonb merge keeps quizSize/vectors/etc. intact. The pace label
        // carries its full preset so the wizard's copy is honest:
        // relaxed 3/quiz 15/day · normal 6/quiz 20/day · review_only 0/0.
        settings: sql`${schedules.settings} || jsonb_build_object(
          'pace', ${pace}::text,
          'newPerQuiz', ${PACE_PRESETS[pace].newPerQuiz}::int,
          'maxNewPerDay', ${PACE_PRESETS[pace].maxNewPerDay}::int
        )`,
      })
      .where(eq(schedules.userId, user.id));

    await tx
      .update(users)
      .set({ onboardingCompletedAt: now })
      .where(eq(users.id, user.id));

    for (const mark of marks) {
      if (mark.rows.length === 0) continue;

      await tx
        .insert(masteryStates)
        .values(mark.rows)
        .onConflictDoUpdate({
          target: [
            masteryStates.userId,
            masteryStates.termType,
            masteryStates.termId,
            masteryStates.vector,
          ],
          set: {
            level: PLACEMENT_LEVEL,
            dueAt: mark.dueAt,
            lastStudiedAt: now,
            introducedAt: null,
          },
        });
    }
  });

  return NextResponse.json({ ok: true, marked });
}
