import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { schedules } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import {
  MAX_HOLIDAY_DAYS,
  holidayDaysOf,
  isValidHolidayDate,
  withHolidayDays,
} from "@/lib/quiz/holidays";

const holidaySchema = z.object({
  date: z.string(),
  remove: z.boolean().optional(),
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

  const parsed = holidaySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid holiday payload" },
      { status: 400 },
    );
  }

  const { date, remove = false } = parsed.data;
  if (!isValidHolidayDate(date)) {
    return NextResponse.json(
      { error: "date must be a UTC YYYY-MM-DD day" },
      { status: 400 },
    );
  }

  const [schedule] = await db
    .select({
      id: schedules.id,
      settings: schedules.settings,
    })
    .from(schedules)
    .where(and(eq(schedules.id, id), eq(schedules.userId, user.id)))
    .limit(1);

  if (!schedule) {
    return NextResponse.json({ error: "schedule not found" }, { status: 404 });
  }

  const current = holidayDaysOf(schedule.settings);
  const next = remove
    ? current.filter((day) => day !== date)
    : Array.from(new Set([...current, date])).sort();

  if (!remove && next.length > MAX_HOLIDAY_DAYS) {
    return NextResponse.json(
      { error: `at most ${MAX_HOLIDAY_DAYS} holiday days` },
      { status: 400 },
    );
  }

  await db
    .update(schedules)
    .set({ settings: withHolidayDays(schedule.settings, next) })
    .where(eq(schedules.id, schedule.id));

  return NextResponse.json({ ok: true, holidayDays: next });
}
