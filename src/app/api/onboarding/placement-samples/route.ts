import { NextResponse } from "next/server";
import { asc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { words } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const WORDS_PER_LEVEL = 5;

/**
 * Placement probe samples: five random words per distinct HSK level.
 * Random per call so every wizard run gets a fresh probe.
 */
export async function GET() {
  try {
    await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  const levels = await db
    .selectDistinct({ level: words.hskLevel })
    .from(words)
    .orderBy(asc(words.hskLevel));

  const levelsWithWords = await Promise.all(
    levels.map(async ({ level }) => {
      const sample = await db
        .select({
          id: words.id,
          simplified: words.simplified,
          traditional: words.traditional,
          pinyinMarked: words.pinyinMarked,
        })
        .from(words)
        .where(eq(words.hskLevel, level))
        .orderBy(sql`random()`)
        .limit(WORDS_PER_LEVEL);

      return { level, words: sample };
    }),
  );

  return NextResponse.json({ levels: levelsWithWords });
}
