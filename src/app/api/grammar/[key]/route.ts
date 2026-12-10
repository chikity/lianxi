import { NextResponse } from "next/server";
import { asc, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import { grammarPoints, sentences } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { loadSentenceViews } from "@/lib/quiz/sentences";

type RouteContext = { params: Promise<{ key: string }> };

export async function GET(_request: Request, context: RouteContext) {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  const { key: rawKey } = await context.params;
  let key = rawKey;
  try {
    key = decodeURIComponent(rawKey);
  } catch {
    key = rawKey;
  }

  const [point] = await db
    .select()
    .from(grammarPoints)
    .where(eq(grammarPoints.key, key))
    .limit(1);

  if (!point) {
    return NextResponse.json({ error: "grammar point not found" }, { status: 404 });
  }

  const rows =
    point.sentenceIds.length === 0
      ? []
      : await db
          .select()
          .from(sentences)
          .where(inArray(sentences.id, point.sentenceIds))
          .orderBy(asc(sentences.hskLevel), asc(sentences.id));

  const views = await loadSentenceViews(user.id, rows, 6);

  return NextResponse.json({
    point: {
      key: point.key,
      display: point.display,
      firstSeenLevel: point.firstSeenLevel,
    },
    level: point.level,
    frequency: point.frequency,
    explanation: point.explanation,
    explanationProvenance: point.explanationProvenance,
    sentences: views,
  });
}
