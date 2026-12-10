import { and, asc, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  hanzi,
  scheduleTerms,
  schedules,
  sentences,
  users,
  words,
  type ScheduleSettings,
} from "@/db/schema";
import { HANDWRITING_ENABLED } from "@/lib/flags";

type TermType = "word" | "hanzi" | "sentence";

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
      vectors: HANDWRITING_ENABLED
        ? ["reading", "meaning", "write"]
        : ["reading", "meaning"],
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
  {
    name: "HSK 1-3 Sentences",
    termType: "sentence",
    settings: {
      ...BASE_SETTINGS,
      vectors: ["translation", "blank"],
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

  if (termType === "sentence") {
    const rows = await db
      .select({ sid: sentences.sid })
      .from(sentences)
      .orderBy(asc(sentences.sid));
    return rows.map((row) => row.sid);
  }

  const rows = await db
    .select({ id: hanzi.id })
    .from(hanzi)
    .orderBy(asc(hanzi.id));
  return rows.map((row) => row.id);
}

/** Keep the hanzi schedule's vectors in sync with FF_HANDWRITING. */
function normalizeHanziVectors(vectors: readonly string[]): string[] {
  const withoutWrite = vectors.filter((vector) => vector !== "write");
  return HANDWRITING_ENABLED ? [...withoutWrite, "write"] : withoutWrite;
}

function sameStringArray(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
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
  const sentenceIds = await termIdsFor("sentence");

  await db.transaction(async (tx) => {
    const locked = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for("update");
    if (locked.length === 0) return;

    for (const seed of DEFAULT_SCHEDULES) {
      const [existing] = await tx
        .select({ id: schedules.id, settings: schedules.settings })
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

      // Idempotently normalize the hanzi schedule's write vector to the flag.
      if (existing && seed.termType === "hanzi") {
        const current = existing.settings;
        const currentVectors =
          Array.isArray(current.vectors) && current.vectors.length > 0
            ? current.vectors
            : seed.settings.vectors;
        const normalized = normalizeHanziVectors(currentVectors);
        if (!sameStringArray(currentVectors, normalized)) {
          await tx
            .update(schedules)
            .set({ settings: { ...current, vectors: normalized } })
            .where(eq(schedules.id, scheduleId));
        }
      }

      const termIds =
        seed.termType === "word"
          ? wordIds
          : seed.termType === "sentence"
            ? sentenceIds
            : hanziIds;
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
