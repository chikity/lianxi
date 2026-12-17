/**
 * Regenerate every failed audio file through the triage API.
 *
 * The triage UI is for judging only (no regenerate buttons); this is the
 * operator command that feeds all failed rows back through the API's
 * seed-rotation pipeline — new attempt, new seed, fresh MP3, row back to
 * untriaged and out of the manifest until re-passed.
 *
 * Run with:  npm run audio:regen-failed               (all failed rows, all levels)
 *            npm run audio:regen-failed -- --level 1
 *            npm run audio:regen-failed -- --dry-run
 *            npm run audio:regen-failed -- --words 2,6   (explicit ids)
 * Requires:  the dev server on :3100 and Breeze TTS on :8080 (start it with
 *            `breeze-run` in the breeze-tts2-fast-streaming-api repo).
 */
import "dotenv/config";

import { and, asc, eq, inArray } from "drizzle-orm";

import { db } from "../src/db";
import * as schema from "../src/db/schema";

const BASE_URL = process.env.TRIAGE_BASE_URL ?? "http://localhost:3100";
const BREEZE_HEALTH = "http://127.0.0.1:8080/health";
const OPERATOR_EMAIL = "triage-operator@lianxi.local";

interface Args {
  level?: number;
  dryRun: boolean;
  words?: number[];
}

function parseArgs(argv: string[]): Args {
  const args: Args = { dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--dry-run") args.dryRun = true;
    else if (argv[i] === "--level") args.level = Number(argv[i + 1]);
    else if (argv[i] === "--words") {
      args.words = argv[i + 1]
        .split(",")
        .map((value) => Number(value.trim()))
        .filter((value) => Number.isInteger(value) && value > 0);
    }
  }
  return args;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  const conditions = [eq(schema.audioTriage.verdict, "fail")];
  if (args.level) conditions.push(eq(schema.words.hskLevel, args.level));
  if (args.words) conditions.push(inArray(schema.audioTriage.wordId, args.words));

  const failed = await db
    .select({
      wordId: schema.audioTriage.wordId,
      attempt: schema.audioTriage.attempt,
      simplified: schema.words.simplified,
      hskLevel: schema.words.hskLevel,
    })
    .from(schema.audioTriage)
    .innerJoin(schema.words, eq(schema.words.id, schema.audioTriage.wordId))
    .where(and(...conditions))
    .orderBy(asc(schema.audioTriage.wordId));

  if (failed.length === 0) {
    console.log("No failed rows match — nothing to regenerate.");
    return;
  }

  console.log(
    `${failed.length} failed row${failed.length === 1 ? "" : "s"} to regenerate:`,
  );
  for (const row of failed) {
    console.log(`  #${row.wordId} ${row.simplified} (L${row.hskLevel}, attempt ${row.attempt})`);
  }
  if (args.dryRun) {
    console.log("Dry run — nothing was regenerated.");
    return;
  }

  // Fail fast with an actionable message if the TTS server is not running.
  try {
    const health = await fetch(BREEZE_HEALTH, { signal: AbortSignal.timeout(4000) });
    const body = (await health.json()) as { status?: string };
    if (body.status !== "ok") throw new Error("not ready");
  } catch {
    console.error(
      "Breeze TTS server is not running at 127.0.0.1:8080. Start it with `breeze-run` and try again.",
    );
    process.exitCode = 1;
    return;
  }

  // Passwordless login (creates the operator account on first use).
  const login = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: OPERATOR_EMAIL }),
  });
  if (!login.ok) {
    console.error(`Login failed (${login.status}). Is the dev server running on :3100?`);
    process.exitCode = 1;
    return;
  }
  const setCookie = login.headers.get("set-cookie") ?? "";
  const session = setCookie.split(";")[0];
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
    console.error(`Regenerate failed (${response.status}): ${detail.slice(0, 300)}`);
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
  for (const row of failed) {
    const item = byId.get(row.wordId);
    if (item?.ok) {
      okCount += 1;
      console.log(`  ✓ #${row.wordId} ${row.simplified} → attempt ${item.attempt} (seed ${item.seed})`);
    } else {
      failCount += 1;
      console.log(`  ✗ #${row.wordId} ${row.simplified}: ${item?.error ?? "no result"}`);
    }
  }
  console.log(
    `Done: ${okCount} regenerated${failCount ? `, ${failCount} failed` : ""}. ` +
      "Rows are untriaged and out of the manifest until re-passed — re-triage them in the triage UI (untriaged filter shows them).",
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
