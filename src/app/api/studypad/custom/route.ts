import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { studyPad, words } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { normalizeTypedPinyin, toMarkedPinyin, tonesOf } from "@/lib/srs";

const HANZI_WORD = /^\p{Script=Han}{1,4}$/u;

const customSchema = z
  .object({
    simplified: z.string().trim().min(1).max(8),
    pinyin: z.string().trim().min(1).max(100).optional(),
    pinyinNum: z.string().trim().min(1).max(100).optional(),
    meaning: z.string().trim().min(1).max(200),
  })
  .refine((value) => Boolean(value.pinyin ?? value.pinyinNum), {
    message: "pinyin is required",
  });

type CanonicalPinyin = {
  pinyinNum: string;
  pinyinMarked: string;
  tones: number[];
};

/**
 * Accept marked ("māo mī"), numbered ("mao1 mi1") or toneless pinyin and
 * normalize to the stored numbered form. Neutral/missing tones become 5, the
 * convention used by the content snapshot.
 */
function canonicalizePinyin(input: string): CanonicalPinyin | null {
  const syllables = normalizeTypedPinyin(input);
  if (syllables.length === 0) return null;

  const valid = syllables.every((syllable) =>
    /^[a-zü]+$/.test(syllable.syllable),
  );
  if (!valid) return null;

  const pinyinNum = syllables
    .map((syllable) => {
      const tone =
        syllable.tone !== null && syllable.tone >= 1 && syllable.tone <= 4
          ? syllable.tone
          : 5;
      return `${syllable.syllable.replace(/ü/g, "u:")}${tone}`;
    })
    .join(" ");
  const pinyinMarked = toMarkedPinyin(pinyinNum).trim();
  if (pinyinMarked.length === 0) return null;

  return { pinyinNum, pinyinMarked, tones: tonesOf(pinyinNum) };
}

function existingResponse(
  ownerUserId: number | null,
  wordId: number,
  userId: number,
) {
  if (ownerUserId === null) {
    return NextResponse.json(
      {
        error: "This word is already in the library.",
        hint: "Add the library word to your pad instead.",
        wordId,
      },
      { status: 409 },
    );
  }

  if (ownerUserId !== userId) {
    return NextResponse.json(
      {
        error: "That word is already taken.",
        hint: "Try a different simplified/pinyin pair.",
      },
      { status: 409 },
    );
  }

  return null;
}

async function findExisting(simplified: string, pinyinNum: string) {
  const [row] = await db
    .select({ id: words.id, ownerUserId: words.ownerUserId })
    .from(words)
    .where(
      and(
        eq(words.simplified, simplified),
        sql`replace(replace(lower(${words.pinyinNum}), 'ü', 'u:'), 'v', 'u:') = ${pinyinNum.toLowerCase()}`,
      ),
    )
    .limit(1);
  return row ?? null;
}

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

  const parsed = customSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "A custom word needs 1–4 hanzi, pinyin, and a meaning." },
      { status: 400 },
    );
  }

  const simplified = parsed.data.simplified;
  if (!HANZI_WORD.test(simplified)) {
    return NextResponse.json(
      { error: "Use 1–4 Chinese characters for the word." },
      { status: 400 },
    );
  }

  const canonical = canonicalizePinyin(
    parsed.data.pinyinNum ?? parsed.data.pinyin ?? "",
  );
  if (!canonical) {
    return NextResponse.json(
      { error: "That pinyin could not be parsed." },
      { status: 400 },
    );
  }

  const meaning = parsed.data.meaning;

  const existing = await findExisting(simplified, canonical.pinyinNum);
  if (existing) {
    const response = existingResponse(existing.ownerUserId, existing.id, user.id);
    if (response) return response;

    await db
      .insert(studyPad)
      .values({ userId: user.id, termType: "word", termId: existing.id })
      .onConflictDoNothing();

    return NextResponse.json({
      ok: true,
      wordId: existing.id,
      existed: true,
      inPad: true,
    });
  }

  const outcome = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(words)
      .values({
        simplified,
        traditional: simplified,
        pinyinNum: canonical.pinyinNum,
        pinyinMarked: canonical.pinyinMarked,
        tones: canonical.tones,
        definitions: [meaning],
        hskLevel: 0,
        frequencyRank: null,
        ownerUserId: user.id,
      })
      .onConflictDoNothing()
      .returning({ id: words.id });

    if (inserted) {
      await tx
        .insert(studyPad)
        .values({ userId: user.id, termType: "word", termId: inserted.id })
        .onConflictDoNothing();
      return { kind: "created" as const, wordId: inserted.id };
    }

    // A concurrent insert won the unique (simplified, pinyin_num) key.
    const [again] = await tx
      .select({ id: words.id, ownerUserId: words.ownerUserId })
      .from(words)
      .where(
        and(
          eq(words.simplified, simplified),
          sql`replace(replace(lower(${words.pinyinNum}), 'ü', 'u:'), 'v', 'u:') = ${canonical.pinyinNum.toLowerCase()}`,
        ),
      )
      .limit(1);

    if (!again) return { kind: "error" as const };
    if (again.ownerUserId !== user.id) {
      return {
        kind: "conflict" as const,
        ownerUserId: again.ownerUserId,
        wordId: again.id,
      };
    }

    await tx
      .insert(studyPad)
      .values({ userId: user.id, termType: "word", termId: again.id })
      .onConflictDoNothing();
    return { kind: "existing" as const, wordId: again.id };
  });

  if (outcome.kind === "error") {
    return NextResponse.json(
      { error: "Could not create that word." },
      { status: 500 },
    );
  }

  if (outcome.kind === "conflict") {
    const response = existingResponse(
      outcome.ownerUserId,
      outcome.wordId,
      user.id,
    );
    if (response) return response;
  }

  return NextResponse.json(
    { ok: true, wordId: outcome.wordId, existed: outcome.kind === "existing" },
    { status: outcome.kind === "created" ? 201 : 200 },
  );
}
