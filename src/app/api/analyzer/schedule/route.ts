import { NextResponse } from "next/server";
import { and, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { scheduleTerms, schedules, words, type ScheduleSettings } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";

const scheduleSchema = z.object({
  termIds: z.array(z.number().int().positive()).min(1).max(600),
});

const MAX_ANALYZER_PILES = 20;
const ANALYZER_PILE_PREFIX = "From your text · ";

const ANALYZER_SETTINGS: ScheduleSettings = {
  quizSize: 10,
  dailyGoal: null,
  newPerQuiz: 6,
  maxNewPerDay: 20,
  pace: "normal",
  reviewsFirst: true,
  vectors: ["hanzi→pinyin", "hanzi→meaning", "meaning→hanzi"],
};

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

  const parsed = scheduleSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "termIds must contain 1–600 word ids" },
      { status: 400 },
    );
  }

  const [pileCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schedules)
    .where(
      and(
        eq(schedules.userId, user.id),
        like(schedules.name, `${ANALYZER_PILE_PREFIX}%`),
      ),
    );

  if (Number(pileCount?.count ?? 0) >= MAX_ANALYZER_PILES) {
    return NextResponse.json(
      { error: `Analyzer pile limit reached (${MAX_ANALYZER_PILES}).` },
      { status: 409 },
    );
  }

  const requested = [...new Set(parsed.data.termIds)];
  const existing = await db
    .select({ id: words.id })
    .from(words)
    .where(
      and(
        inArray(words.id, requested),
        or(isNull(words.ownerUserId), eq(words.ownerUserId, user.id)),
      ),
    );
  const existingIds = new Set(existing.map((row) => row.id));
  const termIds = requested.filter((id) => existingIds.has(id));

  if (termIds.length === 0) {
    return NextResponse.json(
      { error: "none of those words exist" },
      { status: 400 },
    );
  }

  const now = new Date();
  const name = `${ANALYZER_PILE_PREFIX}${now.toISOString().slice(0, 10)}`;

  let scheduleId = 0;
  let createdName = name;

  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(schedules)
      .values({
        userId: user.id,
        name,
        termType: "word",
        settings: ANALYZER_SETTINGS,
      })
      .returning({ id: schedules.id, name: schedules.name });

    if (!created) throw new Error("could not create analyzer schedule");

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
