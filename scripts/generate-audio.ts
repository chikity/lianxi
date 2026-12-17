/**
 * Generate term audio with the local Breeze TTS 2 server into public/audio/.
 *
 * Every utterance uses a registered saved voice (default: the house voice
 * `lianxi` — see docs/audio-spike-plan.md §2) and a fixed seed, so the whole
 * library sounds like one speaker. Files are id-keyed (pinyin slugs collide
 * on homophones), encoded as mono 24 kHz MP3 (~48 kbps), lead-trimmed,
 * tail-padded (never clipped) and loudness-normalized per the plan's §3.
 *
 * The root manifest public/audio/manifest.json maps simplified term → file;
 * /api/audio-spike serves it and AudioSlot renders the speaker button.
 *
 * Run with:  npm run audio:generate                                  (level 1, both house voices)
 *            npm run audio:generate -- --level 2 --force
 *            npm run audio:generate -- --limit 5                     (smoke)
 *            npm run audio:generate -- --words "你好,银行" --voice lianxi-m-pod \
 *                --out preview-x --no-manifest                       (trial run)
 * Requires:  the Breeze server on 127.0.0.1:8080 (start it with breeze-run).
 */
import "dotenv/config";

import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { and, eq, inArray, isNull } from "drizzle-orm";

import { db } from "../src/db";
import * as schema from "../src/db/schema";
import {
  SEED_ROTATION,
  detectArtifact,
  syllableCount,
} from "../src/lib/audio-artifact";

const BREEZE_SPEECH_URL = "http://127.0.0.1:8080/v1/audio/speech";

/** Seed pinned for reproducible generation across every batch. */
const SEED = 1226;

interface CliArgs {
  level: number;
  force: boolean;
  limit?: number;
  voice: string;
  /** Even word ids use this voice, odd ids use `voice` (stable per word). */
  dual?: string;
  out?: string;
  atempo?: number;
  noManifest: boolean;
  words?: string[];
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    level: 1,
    force: false,
    voice: "lianxi-slow",
    noManifest: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--force") args.force = true;
    else if (argv[i] === "--no-manifest") args.noManifest = true;
    else if (argv[i] === "--level") args.level = Number(argv[i + 1]);
    else if (argv[i] === "--limit") args.limit = Number(argv[i + 1]);
    else if (argv[i] === "--voice") args.voice = argv[i + 1];
    else if (argv[i] === "--dual") args.dual = argv[i + 1];
    else if (argv[i] === "--out") args.out = argv[i + 1];
    else if (argv[i] === "--atempo") args.atempo = Number(argv[i + 1]);
    else if (argv[i] === "--words") args.words = argv[i + 1].split(",");
  }
  if (!Number.isInteger(args.level) || args.level < 1) {
    throw new Error("--level must be a positive integer");
  }
  if (args.atempo !== undefined && (args.atempo <= 0.5 || args.atempo >= 2)) {
    throw new Error("--atempo must be between 0.5 and 2");
  }
  return args;
}

/** Raw s16le 24 kHz mono PCM from the Breeze speech endpoint. */
async function generatePcm(
  text: string,
  voice: string,
  seed = SEED,
): Promise<Buffer> {
  const body = new URLSearchParams({
    text,
    voice_id: voice,
    seed: String(seed),
  });
  const res = await fetch(BREEZE_SPEECH_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    throw new Error(`breeze ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Lead-in silence is trimmed (snappy study-round playback) but the tail is
 * only trimmed below -50 dB and then padded — the previous -45 dB tail cut
 * clipped final-syllable decays, making readings end abruptly.
 */
function ffmpegFilter(atempo?: number): string {
  return [
    "silenceremove=start_periods=1:start_threshold=-45dB",
    "areverse",
    "silenceremove=start_periods=1:start_threshold=-50dB",
    "areverse",
    ...(atempo ? [`atempo=${atempo}`] : []),
    "loudnorm=I=-16:TP=-1.5:LRA=11",
    "apad=pad_dur=0.12",
  ].join(",");
}

function encodeMp3(pcm: Buffer, out: string, atempo?: number): void {
  const tmp = join(tmpdir(), `lianxi-audio-${process.pid}-${Date.now()}.raw`);
  writeFileSync(tmp, pcm);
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
        tmp,
        "-af",
        ffmpegFilter(atempo),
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
    rmSync(tmp, { force: true });
  }
}

interface ManifestEntry {
  file: string;
  pinyin: string;
  hsk: number;
}

interface VoiceProvenance {
  id: string;
  instruction: string;
  seed: number;
}

interface AudioManifest {
  _meta: {
    engine: string;
    voices: {
      female: VoiceProvenance;
      male: VoiceProvenance | null;
      rule: string;
    };
    license: string;
    generatedAt: string;
    levels: number[];
  };
  [term: string]: ManifestEntry | AudioManifest["_meta"];
}

/**
 * Locked house-voice designs (provenance only — the voices themselves are
 * frozen assets in scripts/audio-voices/; these texts never re-run).
 */
const VOICE_INSTRUCTIONS: Record<string, string> = {
  "lianxi-slow": /* female house voice */
    "一位温柔自信的年轻女性中文老师，正在给初学中文的外国学生做发音示范。她读得非常慢，语速从容不迫，一个字一个字地清晰读出，声调饱满标准，咬字清晰，方便学生听清每个音节并跟读。声音温暖明亮，像耐心的教学示范录音。",
  "lianxi-m-pod": /* male house voice */
    "一位友好的年轻男性主播，正在中文学习播客里读例句。他说话自然、清晰、放松，像和朋友聊天一样，声调标准，咬字清楚，语速适中，声音温暖明亮，没有播音腔，也不刻意。",
};

const LICENSE_NOTE =
  "BreezeBlue Research and Non-Commercial License: local/self-hosted beta use; " +
  "a commercial launch needs BreezeBlue's paid API (batch-generate once, cache " +
  "files) or an engine swap — recorded in docs/p0-mvp-spec.md §7.";

function manifestPath(): string {
  return join(process.cwd(), "public", "audio", "manifest.json");
}

function loadManifest(): AudioManifest {
  const path = manifestPath();
  if (!existsSync(path)) {
    return {
      _meta: {
        engine: "Breeze TTS 2 (MLX, local) via breeze-tts2-fast-streaming-api",
        voices: {
          female: { id: "lianxi-slow", instruction: "", seed: SEED },
          male: null,
          rule: "",
        },
        license: LICENSE_NOTE,
        generatedAt: new Date().toISOString(),
        levels: [],
      },
    };
  }
  return JSON.parse(readFileSync(path, "utf8")) as AudioManifest;
}

interface WordRow {
  id: number;
  simplified: string;
  pinyin: string;
  pinyinNum: string;
}

async function selectWords(args: CliArgs): Promise<WordRow[]> {
  const conditions = [
    eq(schema.words.hskLevel, args.level),
    isNull(schema.words.ownerUserId),
  ];
  if (args.words) conditions.push(inArray(schema.words.simplified, args.words));

  const rows = await db
    .select({
      id: schema.words.id,
      simplified: schema.words.simplified,
      pinyin: schema.words.pinyinMarked,
      pinyinNum: schema.words.pinyinNum,
    })
    .from(schema.words)
    .where(and(...conditions))
    .orderBy(schema.words.id);

  if (args.words) {
    const missing = args.words.filter(
      (term) => !rows.some((row) => row.simplified === term),
    );
    if (missing.length > 0) {
      console.warn(`Not found in level ${args.level}: ${missing.join(", ")}`);
    }
    const order = new Map(args.words.map((term, index) => [term, index]));
    return [...rows].sort(
      (a, b) => (order.get(a.simplified) ?? 0) - (order.get(b.simplified) ?? 0),
    );
  }
  return rows;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const outDir = join(
    process.cwd(),
    "public",
    "audio",
    args.out ?? `l${args.level}`,
  );
  mkdirSync(outDir, { recursive: true });

  const words = await selectWords(args);
  const batch = args.limit ? words.slice(0, args.limit) : words;
  console.log(
    `Generating ${batch.length} level-${args.level} words with voice ` +
      `'${args.voice}'${args.atempo ? ` (atempo ${args.atempo})` : ""}` +
      ` → ${outDir}…`,
  );

  const manifest = args.noManifest ? null : loadManifest();
  let generated = 0;
  let skipped = 0;
  const failures: { id: number; simplified: string; error: string }[] = [];
  const startedAt = Date.now();

  for (const word of batch) {
    const out = join(outDir, `${word.id}.mp3`);
    if (existsSync(out) && !args.force) {
      skipped += 1;
    } else {
      const voice = args.dual && word.id % 2 === 0 ? args.dual : args.voice;
      const syllables = syllableCount(word.pinyinNum);
      let chosen: string | null = null;
      let bestArtifact: { path: string; duration: number } | null = null;
      let lastError: string | null = null;

      for (const offset of SEED_ROTATION) {
        const seed = SEED + offset;
        const candidatePath = `${out}.cand-${offset}.mp3`;
        let candidate: string | null = null;

        // Network/HTTP retry stays separate from artifact seed rotation.
        for (let networkAttempt = 1; networkAttempt <= 2 && candidate === null; networkAttempt += 1) {
          try {
            const pcm = await generatePcm(word.simplified, voice, seed);
            encodeMp3(pcm, candidatePath, args.atempo);
            candidate = candidatePath;
          } catch (error) {
            lastError = error instanceof Error ? error.message : String(error);
            rmSync(candidatePath, { force: true });
          }
        }
        if (candidate === null) continue;

        const check = await detectArtifact(candidate, syllables);
        if (!check.artifact) {
          chosen = candidate;
          break;
        }
        if (bestArtifact === null || check.duration < bestArtifact.duration) {
          if (bestArtifact) rmSync(bestArtifact.path, { force: true });
          bestArtifact = { path: candidate, duration: check.duration };
        } else {
          rmSync(candidate, { force: true });
        }
      }

      let done = false;
      if (chosen) {
        if (bestArtifact) rmSync(bestArtifact.path, { force: true });
        renameSync(chosen, out);
        done = true;
      } else if (bestArtifact) {
        renameSync(bestArtifact.path, out);
        done = true;
        console.warn(
          `[generate] artifact persisted for #${word.id} ${word.simplified} across all seeds; wrote shortest ${bestArtifact.duration.toFixed(2)}s result`,
        );
      } else {
        failures.push({
          id: word.id,
          simplified: word.simplified,
          error: lastError ?? "generation failed",
        });
      }
      if (!done) continue;
      generated += 1;
      if (generated % 25 === 0) {
        const elapsed = Math.round((Date.now() - startedAt) / 1000);
        console.log(`  ${generated} generated (${elapsed}s elapsed)…`);
      }
    }
    if (manifest) {
      (manifest as Record<string, unknown>)[word.simplified] = {
        file: `${args.out ?? `l${args.level}`}/${word.id}.mp3`,
        pinyin: word.pinyin,
        hsk: args.level,
      };
    }
  }

  if (manifest) {
    manifest._meta.generatedAt = new Date().toISOString();
    if (!manifest._meta.levels.includes(args.level)) {
      manifest._meta.levels.push(args.level);
    }
    manifest._meta.voices = {
      female: {
        id: args.voice,
        instruction: VOICE_INSTRUCTIONS[args.voice] ?? "",
        seed: SEED,
      },
      male: args.dual
        ? {
            id: args.dual,
            instruction: VOICE_INSTRUCTIONS[args.dual] ?? "",
            seed: SEED,
          }
        : null,
      rule: args.dual ? "odd word id → female, even → male" : "single voice",
    };
    writeFileSync(manifestPath(), `${JSON.stringify(manifest, null, 2)}\n`);
  }

  const elapsed = Math.round((Date.now() - startedAt) / 1000);
  console.log(
    `Done in ${elapsed}s: ${generated} generated, ${skipped} skipped, ` +
      `${failures.length} failed.`,
  );
  for (const failure of failures) {
    console.error(`  FAIL ${failure.simplified} (id ${failure.id}): ${failure.error}`);
  }
  process.exitCode = failures.length > 0 ? 1 : 0;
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
