import { NextResponse } from "next/server";
import { z } from "zod";

import { isAuthError, requireUser } from "@/lib/auth";
import {
  MAX_ROLLBACK_DAYS,
  rollbackMissedReviews,
} from "@/lib/quiz/rollback";

/**
 * POST /api/rollback — account-wide rewind for missed reviews.
 *
 * Rolling back N days means "pretend today is N days ago" for due scheduling:
 * mastery rows with due_at in [now − N days, now] are shifted forward by
 * exactly N days, preserving their spacing. Rows due after now were never
 * missed and are left alone. XP, dailies, logs and levels are history and are
 * not changed. Capped at the last 10 days.
 */
const rollbackSchema = z.object({
  daysBack: z.number().int().min(1).max(MAX_ROLLBACK_DAYS),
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

  const parsed = rollbackSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: `daysBack must be an integer from 1 to ${MAX_ROLLBACK_DAYS}` },
      { status: 400 },
    );
  }

  const result = await rollbackMissedReviews(user.id, parsed.data.daysBack);

  return NextResponse.json({
    ok: true,
    shifted: result.shifted,
    daysBack: result.daysBack,
    from: result.from.toISOString(),
    to: result.to.toISOString(),
    semantics:
      "Missed due dates in [from, to] moved forward by (to - from); future due dates untouched. History unchanged.",
  });
}
