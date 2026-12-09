import { NextResponse } from "next/server";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { scheduleTerms, schedules, words } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";

const querySchema = z.object({
  scheduleId: z.coerce.number().int().positive(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(40),
});

export async function GET(request: Request) {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  const url = new URL(request.url);
  const parsed = querySchema.safeParse(
    Object.fromEntries(url.searchParams.entries()),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid schedule-terms query" },
      { status: 400 },
    );
  }

  const { scheduleId, page, pageSize } = parsed.data;

  const [schedule] = await db
    .select({ id: schedules.id, termType: schedules.termType })
    .from(schedules)
    .where(
      and(eq(schedules.id, scheduleId), eq(schedules.userId, user.id)),
    )
    .limit(1);

  if (!schedule) {
    return NextResponse.json({ error: "schedule not found" }, { status: 404 });
  }

  // The wizard grid lists word fields; hanzi schedules have nothing to show.
  if (schedule.termType !== "word") {
    return NextResponse.json({ total: 0, page, pageSize, terms: [] });
  }

  const [totalRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(scheduleTerms)
    .innerJoin(words, eq(words.id, scheduleTerms.termId))
    .where(eq(scheduleTerms.scheduleId, schedule.id));

  const terms = await db
    .select({
      id: words.id,
      simplified: words.simplified,
      traditional: words.traditional,
      pinyinMarked: words.pinyinMarked,
    })
    .from(scheduleTerms)
    .innerJoin(words, eq(words.id, scheduleTerms.termId))
    .where(eq(scheduleTerms.scheduleId, schedule.id))
    .orderBy(asc(scheduleTerms.position), asc(scheduleTerms.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return NextResponse.json({
    total: Number(totalRow?.count ?? 0),
    page,
    pageSize,
    terms,
  });
}
