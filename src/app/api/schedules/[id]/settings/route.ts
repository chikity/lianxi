import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { schedules } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import {
  pileSettingsOf,
  withPileSettings,
} from "@/lib/quiz/pile-settings";

const pilePatchSchema = z
  .object({
    quizSize: z.number().int().min(1).max(100).optional(),
    newPerQuiz: z.number().int().min(0).max(50).optional(),
    maxNewPerDay: z.number().int().min(0).max(200).optional(),
    newTermOrder: z.enum(["list", "random", "reverse"]).optional(),
    mixInMax: z.number().int().min(0).max(20).optional(),
    pace: z.enum(["relaxed", "normal", "review_only"]).optional(),
    reviewsFirst: z.boolean().optional(),
  })
  .strict()
  .refine((patch) => Object.keys(patch).length > 0, {
    message: "empty settings patch",
  });

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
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

  const parsed = pilePatchSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid settings payload" },
      { status: 400 },
    );
  }

  const [schedule] = await db
    .select({ id: schedules.id, settings: schedules.settings })
    .from(schedules)
    .where(and(eq(schedules.id, id), eq(schedules.userId, user.id)))
    .limit(1);

  if (!schedule) {
    return NextResponse.json({ error: "schedule not found" }, { status: 404 });
  }

  const settings = withPileSettings(schedule.settings, parsed.data);

  await db
    .update(schedules)
    .set({ settings })
    .where(eq(schedules.id, schedule.id));

  return NextResponse.json({ ok: true, settings: pileSettingsOf(settings) });
}
