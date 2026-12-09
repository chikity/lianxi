import { NextResponse } from "next/server";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { masteryStates, scheduleTerms, schedules } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { asStoredSettings, withFreezeState } from "@/lib/schedule-settings";

const freezeSchema = z.object({
  frozen: z.boolean(),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  const { id: rawId } = await context.params;
  const id = Number(rawId);
  if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: "schedule not found" }, { status: 404 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const parsed = freezeSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid freeze payload" },
      { status: 400 },
    );
  }

  const [schedule] = await db
    .select({
      id: schedules.id,
      userId: schedules.userId,
      termType: schedules.termType,
      settings: schedules.settings,
    })
    .from(schedules)
    .where(and(eq(schedules.id, id), eq(schedules.userId, user.id)))
    .limit(1);

  if (!schedule) {
    return NextResponse.json({ error: "schedule not found" }, { status: 404 });
  }

  const settings = asStoredSettings(schedule.settings);
  const now = new Date();

  if (parsed.data.frozen) {
    await db
      .update(schedules)
      .set({
        settings: withFreezeState(settings, true, now.toISOString()),
      })
      .where(eq(schedules.id, schedule.id));

    return NextResponse.json({ ok: true, frozen: true });
  }

  // Retroactive thaw: push overdue due dates forward by the frozen duration.
  const frozenAtRaw = settings.frozenAt ?? null;
  const frozenAt = frozenAtRaw ? new Date(frozenAtRaw) : null;
  const elapsedMs =
    frozenAt && Number.isFinite(frozenAt.getTime())
      ? Math.max(0, now.getTime() - frozenAt.getTime())
      : 0;
  const vectors = Array.isArray(settings.vectors) ? settings.vectors : [];

  const shifted = await db.transaction(async (tx) => {
    let count = 0;

    if (elapsedMs > 0 && vectors.length > 0) {
      const termRows = await tx
        .select({ termId: scheduleTerms.termId })
        .from(scheduleTerms)
        .where(eq(scheduleTerms.scheduleId, schedule.id));
      const termIds = termRows.map((row) => row.termId);

      if (termIds.length > 0) {
        const updated = await tx
          .update(masteryStates)
          .set({
            dueAt: sql`${masteryStates.dueAt} + (interval '1 millisecond' * ${elapsedMs}::double precision)`,
          })
          .where(
            and(
              eq(masteryStates.userId, user.id),
              eq(masteryStates.termType, schedule.termType),
              inArray(masteryStates.vector, vectors),
              inArray(masteryStates.termId, termIds),
              lt(masteryStates.dueAt, now),
            ),
          )
          .returning({ id: masteryStates.id });
        count = updated.length;
      }
    }

    await tx
      .update(schedules)
      .set({
        settings: withFreezeState(settings, false, null),
      })
      .where(eq(schedules.id, schedule.id));

    return count;
  });

  return NextResponse.json({ ok: true, frozen: false, shifted });
}
