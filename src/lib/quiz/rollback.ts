/**
 * Account rollback ("rewind") for missed reviews.
 *
 * Semantics (renshuu's observable behavior): rolling back `daysBack` days
 * pretends today is D = now − daysBack days for DUE scheduling only. Every
 * mastery row whose due date fell inside (D, now] was a review the learner
 * missed; shift it forward by (now − D) so its original spacing is preserved.
 * Rows already due in the future were never missed and stay untouched.
 *
 * Only `mastery_states.due_at` changes. XP, dailies, question logs and levels
 * are history and remain untouched.
 */
import { and, eq, gte, lte, sql } from "drizzle-orm";

import { db } from "@/db";
import { masteryStates } from "@/db/schema";

export const MAX_ROLLBACK_DAYS = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

export type RollbackWindow = {
  daysBack: number;
  /** D = now − daysBack days (inclusive lower bound of missed due dates). */
  from: Date;
  /** Upper bound: anything due after now was not missed. */
  to: Date;
  /** now − D, in milliseconds. */
  shiftMs: number;
};

export function rollbackWindow(
  now: Date = new Date(),
  daysBack = 1,
): RollbackWindow {
  const days = Math.min(
    MAX_ROLLBACK_DAYS,
    Math.max(1, Math.trunc(daysBack)),
  );
  const shiftMs = days * DAY_MS;
  return {
    daysBack: days,
    from: new Date(now.getTime() - shiftMs),
    to: now,
    shiftMs,
  };
}

export type RollbackResult = RollbackWindow & { shifted: number };

/** Shift missed due dates forward; returns how many mastery rows moved. */
export async function rollbackMissedReviews(
  userId: number,
  daysBack: number,
  now: Date = new Date(),
): Promise<RollbackResult> {
  const window = rollbackWindow(now, daysBack);

  const updated = await db
    .update(masteryStates)
    .set({
      dueAt: sql`${masteryStates.dueAt} + (interval '1 millisecond' * ${window.shiftMs}::double precision)`,
    })
    .where(
      and(
        eq(masteryStates.userId, userId),
        gte(masteryStates.dueAt, window.from),
        lte(masteryStates.dueAt, window.to),
      ),
    )
    .returning({ id: masteryStates.id });

  return { ...window, shifted: updated.length };
}
