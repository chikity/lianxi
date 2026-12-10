import { NextResponse } from "next/server";
import { asc, desc, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { grammarPoints } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export async function GET(request: Request) {
  try {
    await requireUser();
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
    return NextResponse.json({ error: "invalid query" }, { status: 400 });
  }

  const { page, pageSize } = parsed.data;

  const [totalRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(grammarPoints);
  const total = totalRow?.count ?? 0;

  const rows = await db
    .select({
      key: grammarPoints.key,
      display: grammarPoints.display,
      level: grammarPoints.level,
      frequency: grammarPoints.frequency,
      explanation: grammarPoints.explanation,
    })
    .from(grammarPoints)
    .orderBy(
      desc(grammarPoints.frequency),
      asc(grammarPoints.level),
      asc(grammarPoints.key),
    )
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return NextResponse.json({
    points: rows.map(({ explanation, ...point }) => ({
      ...point,
      hasExplanation: explanation !== null && explanation.trim() !== "",
    })),
    total,
    page,
    pageSize,
  });
}
