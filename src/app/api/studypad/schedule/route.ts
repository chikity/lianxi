import { NextResponse } from "next/server";
import { and, desc, eq, like, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  scheduleTerms,
  schedules,
  studyPad,
  type ScheduleSettings,
} from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";

const MAX_PAD_PILES = 20;
const PAD_PILE_PREFIX = "From your pad · ";

/** Same shape as the analyzer pile; pad pile creation uses word items only. */
const PAD_SETTINGS: ScheduleSettings = {
  quizSize: 10,
  dailyGoal: null,
  newPerQuiz: 6,
  maxNewPerDay: 20,
  pace: "normal",
  reviewsFirst: true,
  vectors: ["hanzi→pinyin", "hanzi→meaning", "meaning→hanzi"],
};

export async function POST() {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  const [pileCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schedules)
    .where(
      and(
        eq(schedules.userId, user.id),
        like(schedules.name, `${PAD_PILE_PREFIX}%`),
      ),
    );

  if (Number(pileCount?.count ?? 0) >= MAX_PAD_PILES) {
    return NextResponse.json(
      { error: `Pad pile limit reached (${MAX_PAD_PILES}).` },
      { status: 409 },
    );
  }

  const wordItems = await db
    .select({ termId: studyPad.termId })
    .from(studyPad)
    .where(
      and(eq(studyPad.userId, user.id), eq(studyPad.termType, "word")),
    )
    .orderBy(desc(studyPad.createdAt), desc(studyPad.id));

  const termIds = [...new Set(wordItems.map((item) => item.termId))].slice(
    0,
    600,
  );

  if (termIds.length === 0) {
    return NextResponse.json(
      { error: "no word items in the pad" },
      { status: 400 },
    );
  }

  const name = `${PAD_PILE_PREFIX}${new Date().toISOString().slice(0, 10)}`;

  let scheduleId = 0;
  let createdName = name;

  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(schedules)
      .values({
        userId: user.id,
        name,
        termType: "word",
        settings: PAD_SETTINGS,
      })
      .returning({ id: schedules.id, name: schedules.name });

    if (!created) throw new Error("could not create pad schedule");

    scheduleId = created.id;
    createdName = created.name;

    await tx.insert(scheduleTerms).values(
      termIds.map((termId, position) => ({
        scheduleId: created.id,
        termId,
        position,
      })),
    );
  });

  return NextResponse.json({
    ok: true,
    scheduleId,
    name: createdName,
    termCount: termIds.length,
  });
}
