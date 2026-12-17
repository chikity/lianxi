/**
 * Advance the audio triage round:
 *   1. LOCK every passed row (verdict='pass' AND locked_at IS NULL).
 *   2. REGENERATE every failed row through the triage API (attempt+1, new
 *      seed, fresh MP3, verdict back to null, manifest exclusion).
 *
 * Locked passes leave the active triage list (they stay served from the
 * manifest); the next round is the regenerated fail queue only.
 *
 * Run with:  npm run audio:next-round
 *            npm run audio:next-round -- --dry-run
 *            npm run audio:next-round -- --lock-only
 * Requires (for regeneration): the dev server on :3100 and Breeze TTS on
 *            :8080 (start it with `breeze-run`).
 */
import "dotenv/config";

import { and, asc, eq, isNull } from "drizzle-orm";

import { db } from "../src/db";
import * as schema from "../src/db/schema";

const BASE_URL = process.env.TRIAGE_BASE_URL ?? "http://localhost:3100";
const BREEZE_HEALTH = "http://127.0.0.1:8080/health";
const OPERATOR_EMAIL = "triage-operator@lianxi.local";

interface Args {
  dryRun: boolean;
  lockOnly: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { dryRun: false, lockOnly: false };
  for (const arg of argv) {
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--lock-only") args.lockOnly = true;
  }
  return args;
}

async function loadFailed() {
  return db
    .select({
      wordId: schema.audioTriage.wordId,
      attempt: schema.audioTriage.attempt,
      simplified: schema.words.simplified,
      hskLevel: schema.words.hskLevel,
    })
    .from(schema.audioTriage)
    .innerJoin(schema.words, eq(schema.words.id, schema.audioTriage.wordId))
    .where(eq(schema.audioTriage.verdict, "fail"))
    .orderBy(asc(schema.audioTriage.wordId));
}

async function countUnlockedPasses(): Promise<number> {
  const rows = await db
    .select({ wordId: schema.audioTriage.wordId })
    .from(schema.audioTriage)
    .where(
      and(
        eq(schema.audioTriage.verdict, "pass"),
        isNull(schema.audioTriage.lockedAt),
      ),
    );
  return rows.length;
}

async function lockPasses(): Promise<number> {
  const rows = await db
    .update(schema.audioTriage)
    .set({ lockedAt: new Date() })
    .where(
      and(
        eq(schema.audioTriage.verdict, "pass"),
        isNull(schema.audioTriage.lockedAt),
      ),
    )
    .returning({ wordId: schema.audioTriage.wordId });
  return rows.length;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const failed = await loadFailed();
  const nextRound =
    failed.reduce((max, row) => Math.max(max, row.attempt), 0) + 1;

  if (args.dryRun) {
    const wouldLock = await countUnlockedPasses();
    console.log(
      `Dry run — would lock ${wouldLock} passed rows. ` +
        (failed.length > 0
          ? `Would regenerate ${failed.length} failed rows → round ${nextRound} queue: ${failed.length} rows awaiting re-check.`
          : "No failed rows to regenerate — locked only."),
    );
    return;
  }

  const locked = await lockPasses();
  console.log(`Locked ${locked} passed rows.`);

  if (args.lockOnly) {
    console.log(
      failed.length > 0
        ? `Locked only (--lock-only) — ${failed.length} failed rows left for regeneration.`
        : "Locked only — no failed rows to regenerate.",
    );
    return;
  }

  if (failed.length === 0) {
    console.log("Regenerated 0 failed rows — locked only.");
    return;
  }

  try {
    const health = await fetch(BREEZE_HEALTH, {
      signal: AbortSignal.timeout(4000),
    });
    const body = (await health.json()) as { status?: string };
    if (body.status !== "ok") throw new Error("not ready");
  } catch {
    console.error(
      "Breeze TTS server is not running at 127.0.0.1:8080. Start it with `breeze-run` and try again.",
    );
    process.exitCode = 1;
    return;
  }

  // Passwordless operator login (creates the account on first use).
  const login = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: OPERATOR_EMAIL }),
  });
  if (!login.ok) {
    console.error(
      `Login failed (${login.status}). Is the dev server running on :3100?`,
    );
    process.exitCode = 1;
    return;
  }
  const session = (login.headers.get("set-cookie") ?? "").split(";")[0];
  if (!session) {
    console.error("Login returned no session cookie.");
    process.exitCode = 1;
    return;
  }

  const response = await fetch(`${BASE_URL}/api/audio-triage/regenerate`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: session },
    body: JSON.stringify({ wordIds: failed.map((row) => row.wordId) }),
    signal: AbortSignal.timeout(30 * 60_000),
  });
  if (!response.ok) {
    const detail = await response.text();
    console.error(
      `Regenerate failed (${response.status}): ${detail.slice(0, 300)}`,
    );
    process.exitCode = 1;
    return;
  }

  const { results } = (await response.json()) as {
    results: {
      wordId: number;
      ok: boolean;
      attempt?: number;
      seed?: number;
      error?: string;
    }[];
  };
  const byId = new Map(results.map((item) => [item.wordId, item]));
  let okCount = 0;
  let failCount = 0;
  let round = nextRound;
  for (const row of failed) {
    const item = byId.get(row.wordId);
    if (item?.ok) {
      okCount += 1;
      if (item.attempt) round = Math.max(round, item.attempt);
      console.log(
        `  ✓ #${row.wordId} ${row.simplified} → attempt ${item.attempt} (seed ${item.seed})`,
      );
    } else {
      failCount += 1;
      console.log(
        `  ✗ #${row.wordId} ${row.simplified}: ${item?.error ?? "no result"}`,
      );
    }
  }

  console.log(
    `Locked ${locked} passed rows. Regenerated ${okCount} failed rows` +
      `${failCount ? ` (${failCount} failed)` : ""} → round ${round} queue: ` +
      `${okCount} rows awaiting re-check.`,
  );
  process.exitCode = failCount > 0 ? 1 : 0;
}

main()
  .then(() => db.$client.end())
  .catch((error) => {
    console.error(error);
    try {
      db.$client.end();
    } catch {
      // ignore close errors
    }
    process.exit(1);
  });
