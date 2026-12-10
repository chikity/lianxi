import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { qaCases, qaResults } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";

const resultSchema = z.object({
  caseId: z.number().int().positive(),
  status: z.enum(["pass", "fail", "concern"]).nullable(),
  notes: z.string().max(5000).default(""),
});

export async function POST(request: Request) {
  try {
    await requireUser();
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

  const parsed = resultSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid QA result payload" },
      { status: 400 },
    );
  }

  const { caseId, status, notes } = parsed.data;

  const [existing] = await db
    .select({ id: qaCases.id })
    .from(qaCases)
    .where(eq(qaCases.id, caseId))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "case not found" }, { status: 404 });
  }

  if (status === null) {
    // Clearing the verdict removes the result row (and its notes).
    await db.delete(qaResults).where(eq(qaResults.caseId, caseId));
    return NextResponse.json({ ok: true });
  }

  await db
    .insert(qaResults)
    .values({ caseId, status, notes, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: qaResults.caseId,
      set: { status, notes, updatedAt: new Date() },
    });

  return NextResponse.json({ ok: true });
}
