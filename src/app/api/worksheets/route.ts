import { NextResponse } from "next/server";
import { and, eq, inArray, lte, sql } from "drizzle-orm";

import { db } from "@/db";
import { hanzi, masteryStates } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import type {
  WorksheetChar,
  WorksheetsResponse,
} from "@/components/worksheets/types";

export const dynamic = "force-dynamic";

const MAX_CHARS = 24;
const MAX_RAW_LENGTH = 1_000;

type HanziRow = {
  id: number;
  char: string;
  readings: { pinyinNum: string; pinyinMarked: string; gloss: string[] }[];
  meanings: string[];
  strokeCount: number;
  strokeData: { strokes: string[]; medians: number[][][] } | null;
};

function toWorksheetChar(row: HanziRow): WorksheetChar {
  const reading = row.readings[0];
  return {
    id: row.id,
    char: row.char,
    pinyin: reading?.pinyinMarked ?? "",
    meaning: row.meanings.slice(0, 2).join("; "),
    strokeCount: row.strokeCount,
    strokeData: row.strokeData ?? null,
  };
}

function charColumns() {
  return {
    id: hanzi.id,
    char: hanzi.char,
    readings: hanzi.readings,
    meanings: hanzi.meanings,
    strokeCount: hanzi.strokeCount,
    strokeData: hanzi.strokeData,
  };
}

async function loadRequested(chars: string[]): Promise<WorksheetsResponse> {
  if (chars.length === 0) {
    return { chars: [], skipped: [], note: null };
  }

  const rows = await db
    .select(charColumns())
    .from(hanzi)
    .where(inArray(hanzi.char, chars));

  const byChar = new Map(rows.map((row) => [row.char, row]));
  const found = chars.flatMap((char) => {
    const row = byChar.get(char);
    return row ? [toWorksheetChar(row)] : [];
  });
  const skipped = chars.filter((char) => !byChar.has(char));

  return {
    chars: found,
    skipped,
    note:
      skipped.length > 0
        ? `Skipped ${skipped.join(", ")} — not in the character dictionary.`
        : null,
  };
}

async function loadDue(userId: number): Promise<WorksheetsResponse> {
  const dueRows = await db
    .select({ termId: masteryStates.termId })
    .from(masteryStates)
    .where(
      and(
        eq(masteryStates.userId, userId),
        eq(masteryStates.termType, "hanzi"),
        lte(masteryStates.dueAt, new Date()),
      ),
    )
    .groupBy(masteryStates.termId)
    .orderBy(sql`min(${masteryStates.dueAt})`)
    .limit(MAX_CHARS);

  const ids = dueRows.map((row) => row.termId);
  if (ids.length === 0) {
    return { chars: [], skipped: [], note: null };
  }

  const rows = await db
    .select(charColumns())
    .from(hanzi)
    .where(inArray(hanzi.id, ids));
  const byId = new Map(rows.map((row) => [row.id, row]));

  return {
    chars: ids.flatMap((id) => {
      const row = byId.get(id);
      return row ? [toWorksheetChar(row)] : [];
    }),
    skipped: [],
    note: null,
  };
}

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
  if (url.searchParams.get("due") === "true") {
    return NextResponse.json(await loadDue(user.id));
  }

  const raw = url.searchParams.get("chars") ?? "";
  if (raw.length > MAX_RAW_LENGTH) {
    return NextResponse.json(
      { error: `Choose up to ${MAX_CHARS} characters.` },
      { status: 400 },
    );
  }

  // Accept comma/space-separated lists and compact lists like "一二三".
  const requested = [
    ...new Set(
      Array.from(raw).filter((char) => !/[\s,，、]/.test(char)),
    ),
  ];

  if (requested.length > MAX_CHARS) {
    return NextResponse.json(
      { error: `Choose up to ${MAX_CHARS} characters.` },
      { status: 400 },
    );
  }

  return NextResponse.json(await loadRequested(requested));
}
