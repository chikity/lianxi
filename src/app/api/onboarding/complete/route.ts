import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { schedules, users } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";

const onboardingSchema = z.object({
  persona: z.enum(["fresh", "some", "place"]),
  pace: z.enum(["relaxed", "normal", "review_only"]),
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

  const parsed = onboardingSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid onboarding payload" },
      { status: 400 },
    );
  }

  // `persona` is validated for the wizard contract; pace is what persists in M2.
  const { pace } = parsed.data;
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(schedules)
      .set({
        // jsonb merge keeps quizSize/vectors/etc. intact.
        settings: sql`${schedules.settings} || jsonb_build_object('pace', ${pace}::text)`,
      })
      .where(eq(schedules.userId, user.id));

    await tx
      .update(users)
      .set({ onboardingCompletedAt: now })
      .where(eq(users.id, user.id));
  });

  return NextResponse.json({ ok: true });
}
