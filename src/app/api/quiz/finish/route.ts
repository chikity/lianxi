import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { quizSessions } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";

const finishSchema = z.object({
  sessionId: z.number().int().positive(),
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

  const parsed = finishSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid sessionId" },
      { status: 400 },
    );
  }

  const updated = await db
    .update(quizSessions)
    .set({ status: "completed" })
    .where(
      and(
        eq(quizSessions.id, parsed.data.sessionId),
        eq(quizSessions.userId, user.id),
      ),
    )
    .returning({ id: quizSessions.id });

  if (updated.length === 0) {
    return NextResponse.json({ error: "session not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
