import { NextResponse } from "next/server";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { inArray } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { audioTriage, words } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import {
  SEED_ROTATION,
  detectArtifact,
  syllableCount,
} from "@/lib/audio-artifact";
import {
  AUDIO_ROOT,
  manifestFileFor,
  readManifest,
  removeManifestTerm,
  voiceForWord,
  writeManifest,
} from "@/lib/audio-triage";
import type {
  RegenerateResponse,
  RegenerateResult,
} from "@/components/audio-triage/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BREEZE_BASE = "http://127.0.0.1:8080";
const BREEZE_SPEECH_URL = `${BREEZE_BASE}/v1/audio/speech`;
const SEED_BASE = 1226;
const FILTER =
  "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-16:TP=-1.5:LRA=11,apad=pad_dur=0.12";

const regenerateSchema = z.object({
  wordIds: z.array(z.number().int().positive()).min(1).max(1000),
});

async function breezeHealthy(): Promise<boolean> {
  try {
    const response = await fetch(`${BREEZE_BASE}/health`, {
      signal: AbortSignal.timeout(5_000),
      cache: "no-store",
    });
    if (!response.ok) return false;
    const body = (await response.json()) as { status?: string };
    return body.status === "ok";
  } catch {
    return false;
  }
}

async function generatePcm(
  text: string,
  voiceId: string,
  seed: number,
): Promise<Buffer> {
  const body = new URLSearchParams({
    text,
    voice_id: voiceId,
    seed: String(seed),
  });
  const response = await fetch(BREEZE_SPEECH_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok) {
    throw new Error(
      `Breeze ${response.status}: ${(await response.text()).slice(0, 200)}`,
    );
  }
  return Buffer.from(await response.arrayBuffer());
}

function encodeMp3(pcm: Buffer, out: string, tempSeed: string): void {
  const temp = path.join(tmpdir(), `lianxi-triage-${tempSeed}.s16le`);
  writeFileSync(temp, pcm);
  try {
    const result = spawnSync(
      "ffmpeg",
      [
        "-f",
        "s16le",
        "-ar",
        "24000",
        "-ac",
        "1",
        "-i",
        temp,
        "-af",
        FILTER,
        "-ar",
        "24000",
        "-ac",
        "1",
        "-codec:a",
        "libmp3lame",
        "-b:a",
        "48k",
        "-y",
        out,
      ],
      { stdio: ["ignore", "ignore", "pipe"] },
    );
    if (result.status !== 0) {
      throw new Error(
        `ffmpeg failed: ${(result.stderr?.toString() ?? "").slice(0, 300)}`,
      );
    }
    if (!existsSync(out) || statSync(out).size < 2048) {
      throw new Error("suspiciously small output");
    }
  } finally {
    rmSync(temp, { force: true });
  }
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

  if (!(await breezeHealthy())) {
    return NextResponse.json(
      {
        error:
          "Breeze TTS server is not reachable at 127.0.0.1:8080. Start it with `breeze-run` and try again.",
      },
      { status: 503 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const parsed = regenerateSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "wordIds must be 1–1000 positive integers" },
      { status: 400 },
    );
  }

  const wordIds = [...new Set(parsed.data.wordIds)];

  const wordRows = await db
    .select({
      id: words.id,
      simplified: words.simplified,
      pinyinMarked: words.pinyinMarked,
      pinyinNum: words.pinyinNum,
      hskLevel: words.hskLevel,
    })
    .from(words)
    .where(inArray(words.id, wordIds));

  const triageRows = await db
    .select({ wordId: audioTriage.wordId, attempt: audioTriage.attempt })
    .from(audioTriage)
    .where(inArray(audioTriage.wordId, wordIds));

  const wordsById = new Map(wordRows.map((word) => [word.id, word]));
  const attempts = new Map(
    triageRows.map((row) => [row.wordId, row.attempt]),
  );

  const manifest = await readManifest();
  let manifestChanged = false;
  const results: RegenerateResult[] = [];

  // Sequential on purpose: Breeze serves one generation at a time.
  for (const wordId of wordIds) {
    const word = wordsById.get(wordId);
    if (!word) {
      results.push({ wordId, ok: false, error: "word not found" });
      continue;
    }

    const voice = voiceForWord(word.id);
    const nextAttempt = (attempts.get(word.id) ?? 1) + 1;
    const file = manifestFileFor(word.id, word.hskLevel);
    const out = path.join(AUDIO_ROOT, file);
    const syllables = syllableCount(word.pinyinNum);

    try {
      mkdirSync(path.dirname(out), { recursive: true });

      let chosen: { path: string; seed: number } | null = null;
      let bestArtifact: { path: string; duration: number; seed: number } | null =
        null;
      let lastError: string | null = null;

      for (const offset of SEED_ROTATION) {
        const seed = SEED_BASE + nextAttempt * 1000 + offset;
        const candidatePath = `${out}.cand-${offset}.mp3`;
        try {
          const pcm = await generatePcm(word.simplified, voice.id, seed);
          encodeMp3(
            pcm,
            candidatePath,
            `${process.pid}-${word.id}-${Date.now()}-${offset}`,
          );
          const check = await detectArtifact(candidatePath, syllables);
          if (!check.artifact) {
            chosen = { path: candidatePath, seed };
            break;
          }
          if (bestArtifact === null || check.duration < bestArtifact.duration) {
            if (bestArtifact) rmSync(bestArtifact.path, { force: true });
            bestArtifact = {
              path: candidatePath,
              duration: check.duration,
              seed,
            };
          } else {
            rmSync(candidatePath, { force: true });
          }
        } catch (error) {
          lastError = error instanceof Error ? error.message : String(error);
          rmSync(candidatePath, { force: true });
        }
      }

      let winningSeed: number;
      if (chosen) {
        if (bestArtifact) rmSync(bestArtifact.path, { force: true });
        renameSync(chosen.path, out);
        winningSeed = chosen.seed;
      } else if (bestArtifact) {
        renameSync(bestArtifact.path, out);
        winningSeed = bestArtifact.seed;
        console.warn(
          `[regenerate] artifact persisted for #${word.id} ${word.simplified} across all seeds; wrote shortest ${bestArtifact.duration.toFixed(2)}s result`,
        );
      } else {
        throw new Error(lastError ?? "generation failed");
      }

      const now = new Date();
      await db
        .insert(audioTriage)
        .values({
          wordId: word.id,
          attempt: nextAttempt,
          verdict: null,
          triagedBy: user.id,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: audioTriage.wordId,
          set: {
            attempt: nextAttempt,
            verdict: null,
            triagedBy: user.id,
            updatedAt: now,
          },
        });

      if (removeManifestTerm(manifest, word.simplified)) {
        manifestChanged = true;
      }

      results.push({
        wordId: word.id,
        ok: true,
        attempt: nextAttempt,
        seed: winningSeed,
        voice: voice.id,
      });
    } catch (error) {
      results.push({
        wordId: word.id,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (manifestChanged) {
    await writeManifest(manifest);
  }

  const failed = results.filter((result) => !result.ok).length;
  const body: RegenerateResponse = {
    ok: failed === 0,
    results,
    triagedBy: user.email.split("@")[0] ?? null,
    ...(failed > 0
      ? { error: `${failed} of ${results.length} regenerations failed.` }
      : {}),
  };
  return NextResponse.json(body, { status: failed > 0 ? 500 : 200 });
}
