import { and, asc, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  hanzi,
  scheduleTerms,
  schedules,
  words,
  type ScheduleSettings,
} from "@/db/schema";

type TermType = "word" | "hanzi";

type ScheduleSeed = {
  name: string;
  termType: TermType;
  settings: ScheduleSettings;
};

const BASE_SETTINGS: Omit<ScheduleSettings, "vectors"> = {
  quizSize: 10,
  dailyGoal: null,
  newPerQuiz: 6,
  maxNewPerDay: 20,
  pace: "normal",
  reviewsFirst: true,
};

/** Schedules every new account starts with (idempotency guard uses `name`). */
export const DEFAULT_SCHEDULES: readonly ScheduleSeed[] = [
  {
    name: "HSK 1 Words",
    termType: "word",
    settings: {
      ...BASE_SETTINGS,
      vectors: ["hanzi→pinyin", "hanzi→meaning", "meaning→hanzi"],
    },
  },
  {
    name: "HSK 1 Hanzi",
    termType: "hanzi",
    settings: {
      ...BASE_SETTINGS,
      vectors: ["reading", "meaning"],
    },
  },
];

async function termIdsFor(termType: TermType): Promise<number[]> {
  // Empty content tables are valid (parallel content lane may not have imported
  // yet): the schedule is still created, just without terms.
  if (termType === "word") {
    const rows = await db
      .select({ id: words.id })
      .from(words)
      .orderBy(asc(words.id));
    return rows.map((row) => row.id);
  }

  const rows = await db
    .select({ id: hanzi.id })
    .from(hanzi)
    .orderBy(asc(hanzi.id));
  return rows.map((row) => row.id);
}

/**
 * Create the starter schedules for a freshly created user and populate their
 * terms (position = array index over the current content table).
 *
 * Only called on user creation, but each seed is guarded against duplicate
 * schedule names per user so a retried/raced login cannot double-create.
 */
export async function createUserDefaults(userId: number): Promise<void> {
  for (const seed of DEFAULT_SCHEDULES) {
    await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: schedules.id })
        .from(schedules)
        .where(
          and(eq(schedules.userId, userId), eq(schedules.name, seed.name)),
        )
        .limit(1);

      if (existing.length > 0) return;

      const [created] = await tx
        .insert(schedules)
        .values({
          userId,
          name: seed.name,
          termType: seed.termType,
          settings: seed.settings,
        })
        .returning({ id: schedules.id });

      if (!created) return;

      const termIds = await termIdsFor(seed.termType);
      if (termIds.length === 0) return;

      await tx.insert(scheduleTerms).values(
        termIds.map((termId, position) => ({
          scheduleId: created.id,
          termId,
          position,
        })),
      );
    });
  }
}
