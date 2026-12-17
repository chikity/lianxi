import { NextResponse } from "next/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { audioTriage, users, words } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import {
  applyVerdictToManifest,
  manifestEntryFor,
  manifestFileFor,
  readManifest,
  voiceForWord,
  writeManifest,
} from "@/lib/audio-triage";
import type {
  AudioTriageResponse,
  AudioTriageRow,
  AudioTriageVerdict,
} from "@/components/audio-triage/types";

export const dynamic = "force-dynamic";

const levelSchema = z.coerce.number().int().min(1).max(9).default(1);

const saveSchema = z.object({
  wordId: z.number().int().positive(),
  verdict: z.enum(["pass", "fail"]),
  reasons: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
  comment: z.string().trim().max(2000).optional(),
});

function verdictOf(value: string | null): AudioTriageVerdict | null {
  return value === "pass" || value === "fail" ? value : null;
}

function rowOf(
  word: {
    id: number;
    simplified: string;
    pinyinMarked: string;
    hskLevel: number;
  },
  triage: {
    attempt: number | null;
    verdict: string | null;
    reasons: string[] | null;
    comment: string | null;
    triagedBy: string | null;
    lockedAt: Date | null;
    updatedAt: Date | null;
  } | null,
  manifest: Awaited<ReturnType<typeof readManifest>>,
): AudioTriageRow {
  const entry = manifestEntryFor(manifest, word.simplified);
  const voice = voiceForWord(word.id);
  return {
    wordId: word.id,
    simplified: word.simplified,
    pinyinMarked: word.pinyinMarked,
    hskLevel: word.hskLevel,
    file: entry?.file ?? manifestFileFor(word.id, word.hskLevel),
    voice: voice.gender,
    voiceId: voice.id,
    attempt: triage?.attempt ?? 1,
    verdict: verdictOf(triage?.verdict ?? null),
    reasons: triage?.reasons ?? [],
    comment: triage?.comment ?? null,
    triagedBy: triage?.triagedBy ?? null,
    locked: triage?.lockedAt != null,
    updatedAt: triage?.updatedAt?.toISOString() ?? "",
    inManifest: entry !== null,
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
  const parsed = levelSchema.safeParse(url.searchParams.get("level") ?? "1");
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid level" }, { status: 400 });
  }
  const level = parsed.data;

  const manifest = await readManifest();
  const levels = Array.isArray(manifest._meta.levels)
    ? manifest._meta.levels
    : [1];
  const hasAudio = Object.entries(manifest).some(
    ([term, entry]) =>
      term !== "_meta" &&
      typeof entry === "object" &&
      entry !== null &&
      "hsk" in entry &&
      entry.hsk === level,
  );

  if (!hasAudio) {
    const body: AudioTriageResponse = {
      level,
      levels,
      rows: [],
      counts: { pass: 0, fail: 0, untriaged: 0, total: 0 },
    };
    return NextResponse.json(body);
  }

  const rows = await db
    .select({
      id: words.id,
      simplified: words.simplified,
      pinyinMarked: words.pinyinMarked,
      hskLevel: words.hskLevel,
      attempt: audioTriage.attempt,
      verdict: audioTriage.verdict,
      reasons: audioTriage.reasons,
      comment: audioTriage.comment,
      triagedByEmail: users.email,
      lockedAt: audioTriage.lockedAt,
      updatedAt: audioTriage.updatedAt,
    })
    .from(words)
    .leftJoin(audioTriage, eq(audioTriage.wordId, words.id))
    .leftJoin(users, eq(audioTriage.triagedBy, users.id))
    .where(and(eq(words.hskLevel, level), isNull(words.ownerUserId)))
    .orderBy(asc(words.id));

  const triageRows = rows.map((row) =>
    rowOf(
      {
        id: row.id,
        simplified: row.simplified,
        pinyinMarked: row.pinyinMarked,
        hskLevel: row.hskLevel,
      },
      {
        attempt: row.attempt,
        verdict: row.verdict,
        reasons: row.reasons,
        comment: row.comment,
        triagedBy: row.triagedByEmail
          ? (row.triagedByEmail.split("@")[0] ?? null)
          : null,
        lockedAt: row.lockedAt,
        updatedAt: row.updatedAt,
      },
      manifest,
    ),
  );

  const counts = {
    pass: triageRows.filter((row) => row.verdict === "pass").length,
    fail: triageRows.filter((row) => row.verdict === "fail").length,
    untriaged: triageRows.filter((row) => row.verdict === null).length,
    total: triageRows.length,
  };

  const body: AudioTriageResponse = {
    level,
    levels,
    rows: triageRows,
    counts,
  };
  return NextResponse.json(body);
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

  const parsed = saveSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid triage payload" }, { status: 400 });
  }

  const [word] = await db
    .select({
      id: words.id,
      simplified: words.simplified,
      pinyinMarked: words.pinyinMarked,
      hskLevel: words.hskLevel,
    })
    .from(words)
    .where(eq(words.id, parsed.data.wordId))
    .limit(1);
  if (!word) {
    return NextResponse.json({ error: "word not found" }, { status: 404 });
  }

  const [existing] = await db
    .select({
      attempt: audioTriage.attempt,
      reasons: audioTriage.reasons,
      comment: audioTriage.comment,
      lockedAt: audioTriage.lockedAt,
    })
    .from(audioTriage)
    .where(eq(audioTriage.wordId, word.id))
    .limit(1);

  const reasons = parsed.data.reasons ?? existing?.reasons ?? [];
  const comment =
    parsed.data.comment === undefined
      ? existing?.comment ?? null
      : parsed.data.comment.length > 0
        ? parsed.data.comment
        : null;
  const attempt = existing?.attempt ?? 1;
  const now = new Date();

  await db
    .insert(audioTriage)
    .values({
      wordId: word.id,
      attempt,
      verdict: parsed.data.verdict,
      reasons,
      comment,
      triagedBy: user.id,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: audioTriage.wordId,
      set: {
        verdict: parsed.data.verdict,
        reasons,
        comment,
        triagedBy: user.id,
        updatedAt: now,
      },
    });

  const manifest = await readManifest();
  applyVerdictToManifest(manifest, word, parsed.data.verdict);
  await writeManifest(manifest);

  const row = rowOf(
    word,
    {
      attempt,
      verdict: parsed.data.verdict,
      reasons,
      comment,
      triagedBy: user.email.split("@")[0] ?? null,
      lockedAt: existing?.lockedAt ?? null,
      updatedAt: now,
    },
    manifest,
  );

  return NextResponse.json({
    ok: true,
    row,
    manifestIncluded: parsed.data.verdict === "pass",
  });
}
