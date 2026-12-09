import { and, asc, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  hanzi,
  scheduleTerms,
  schedules,
  users,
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

/** Schedules every account has (idempotency guard uses `name`). */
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
  {
    name: "HSK 1 Tones",
    termType: "word",
    settings: {
      ...BASE_SETTINGS,
      vectors: ["tones"],
    },
  },
];

async function termIdsFor(termType: TermType): Promise<number[]> {
  // Empty content tables are valid (content may be imported later): schedules
  // are still created and are backfilled on the next login.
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
 * Idempotently ensure the three default schedules exist and contain the
 * CURRENT full dictionary (position = id order). Called on every login so
 * existing users gain the tones schedule and later content imports are
 * backfilled.
 *
 * A `FOR UPDATE` lock on the user row serializes concurrent logins for the
 * same account, so schedules/terms cannot be duplicated by a race.
 */
export async function ensureSchedules(userId: number): Promise<void> {
  const wordIds = await termIdsFor("word");
  const hanziIds = await termIdsFor("hanzi");

  await db.transaction(async (tx) => {
    const locked = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for("update");
    if (locked.length === 0) return;

    for (const seed of DEFAULT_SCHEDULES) {
      const [existing] = await tx
        .select({ id: schedules.id })
        .from(schedules)
        .where(
          and(eq(schedules.userId, userId), eq(schedules.name, seed.name)),
        )
        .limit(1);

      let scheduleId: number;
      if (existing) {
        scheduleId = existing.id;
      } else {
        const [created] = await tx
          .insert(schedules)
          .values({
            userId,
            name: seed.name,
            termType: seed.termType,
            settings: seed.settings,
          })
          .returning({ id: schedules.id });
        if (!created) continue;
        scheduleId = created.id;
      }

      const termIds = seed.termType === "word" ? wordIds : hanziIds;
      if (termIds.length === 0) continue;

      const existingTerms = await tx
        .select({ termId: scheduleTerms.termId })
        .from(scheduleTerms)
        .where(eq(scheduleTerms.scheduleId, scheduleId));
      const present = new Set(existingTerms.map((row) => row.termId));

      const missing = termIds
        .map((termId, position) => ({ termId, position }))
        .filter((row) => !present.has(row.termId));

      if (missing.length === 0) continue;

      await tx.insert(scheduleTerms).values(
        missing.map((row) => ({
          scheduleId,
          termId: row.termId,
          position: row.position,
        })),
      );
    }
  });
}
