import { NextResponse } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { masteryStates, scheduleTerms, schedules } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { loadDueHistogram } from "@/lib/quiz/mastery";
import { MASTERY_INTERVAL_DAYS, idealDueDate, pickDueDate } from "@/lib/srs";

const bulkSchema = z.object({
  termIds: z.array(z.number().int().positive()).max(600),
  level: z.number().int().min(2).max(9).default(6),
  termType: z.enum(["word", "hanzi"]).default("word"),
});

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

  const parsed = bulkSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid bulk mastery payload" },
      { status: 400 },
    );
  }

  const { level, termType } = parsed.data;
  const requestedTermIds = [...new Set(parsed.data.termIds)];

  const [schedule] = await db
    .select({ id: schedules.id, settings: schedules.settings })
    .from(schedules)
    .where(
      and(eq(schedules.userId, user.id), eq(schedules.termType, termType)),
    )
    .orderBy(asc(schedules.id))
    .limit(1);

  if (!schedule || requestedTermIds.length === 0) {
    return NextResponse.json({
      marked: 0,
      skipped: requestedTermIds.length,
    });
  }

  const vectors = Array.isArray(schedule.settings?.vectors)
    ? [...new Set(schedule.settings.vectors)]
    : [];

  const memberRows = await db
    .select({ termId: scheduleTerms.termId })
    .from(scheduleTerms)
    .where(
      and(
        eq(scheduleTerms.scheduleId, schedule.id),
        inArray(scheduleTerms.termId, requestedTermIds),
      ),
    );
  const memberTermIds = new Set(memberRows.map((row) => row.termId));

  if (vectors.length === 0 || memberTermIds.size === 0) {
    return NextResponse.json({
      marked: 0,
      skipped: requestedTermIds.length - memberTermIds.size,
    });
  }

  const now = new Date();
  // Bulk mark is not a study event: introducedAt stays NULL so it doesn't
  // count toward the new-terms daily or the maxNewPerDay cap.
  const histogram = await loadDueHistogram(user.id, now);
  const dueAt = pickDueDate(
    idealDueDate(now, level),
    MASTERY_INTERVAL_DAYS[level] ?? 0,
    histogram,
  );

  const rows = [...memberTermIds].flatMap((termId) =>
    vectors.map((vector) => ({
      userId: user.id,
      termType,
      termId,
      vector,
      level,
      dueAt,
      lastStudiedAt: now,
      introducedAt: null,
    })),
  );

  await db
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
        level,
        dueAt,
        lastStudiedAt: now,
        introducedAt: null,
      },
    });

  return NextResponse.json({
    marked: rows.length,
    skipped: requestedTermIds.length - memberTermIds.size,
  });
}
