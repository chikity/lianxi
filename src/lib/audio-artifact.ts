import { spawnSync } from "node:child_process";

/**
 * Trailing-artifact detector for generated word audio.
 *
 * Breeze generation is deterministic per (text, voice, seed): a bad seed
 * reproduces the same babble byte-for-byte. The detector flags two signatures:
 *   1. overall duration > 0.7 * syllables + 0.3 seconds;
 *   2. sound resuming after a >= 0.35s silence that starts after the first
 *      0.5s of audio (a post-word babble burst).
 *
 * 一点儿's slow-voice inter-syllable gaps reach 0.42s, but its late erhua gap
 * is ~0.32s, under the 0.35s post-pause threshold; the duration rule stays the
 * primary guard for slow legitimate files.
 */
export const SEED_ROTATION: readonly number[] = Object.freeze([
  0, 17, 34, 51, 68,
]);

export interface ArtifactCheck {
  artifact: boolean;
  duration: number;
  reason?: string;
}

/** Count spoken syllables; erhua suffix tokens ("r", "r5") do not count. */
export function syllableCount(pinyinNum: string): number {
  return pinyinNum
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .filter((token) => !/^r[0-5]?$/i.test(token)).length;
}

function probeDuration(mp3Path: string): number {
  const result = spawnSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      mp3Path,
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  if (result.status !== 0) return Number.NaN;
  return Number.parseFloat((result.stdout ?? "").trim());
}

interface SilenceSpan {
  start: number;
  end: number | null;
}

function detectSilences(mp3Path: string): SilenceSpan[] {
  const result = spawnSync(
    "ffmpeg",
    [
      "-hide_banner",
      "-nostats",
      "-i",
      mp3Path,
      "-af",
      "silencedetect=noise=-35dB:d=0.15",
      "-f",
      "null",
      "-",
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  const stderr = result.stderr ?? "";
  const spans: SilenceSpan[] = [];
  let open: SilenceSpan | null = null;

  for (const line of stderr.split("\n")) {
    const startMatch = line.match(/silence_start:\s*(-?\d+(?:\.\d+)?)/);
    if (startMatch?.[1]) {
      if (open) spans.push(open);
      open = { start: Number(startMatch[1]), end: null };
      continue;
    }
    const endMatch = line.match(/silence_end:\s*(-?\d+(?:\.\d+)?)/);
    if (endMatch?.[1]) {
      const end = Number(endMatch[1]);
      if (open) {
        open.end = end;
        spans.push(open);
        open = null;
      } else {
        spans.push({ start: 0, end });
      }
    }
  }
  if (open) spans.push(open);
  return spans;
}

export async function detectArtifact(
  mp3Path: string,
  syllables: number,
): Promise<ArtifactCheck> {
  const duration = probeDuration(mp3Path);
  if (!Number.isFinite(duration)) {
    return {
      artifact: true,
      duration: 0,
      reason: "ffprobe could not measure duration",
    };
  }

  const reasons: string[] = [];
  const maxDuration = 0.7 * syllables + 0.3;
  if (duration > maxDuration) {
    reasons.push(
      `duration ${duration.toFixed(2)}s exceeds ${maxDuration.toFixed(2)}s for ${syllables} syllable${syllables === 1 ? "" : "s"}`,
    );
  }

  for (const silence of detectSilences(mp3Path)) {
    if (silence.end === null) continue;
    const gap = silence.end - silence.start;
    if (silence.start >= 0.5 && gap >= 0.35) {
      reasons.push(
        `sound resumes after ${gap.toFixed(2)}s silence starting at ${silence.start.toFixed(2)}s`,
      );
      break;
    }
  }

  return reasons.length > 0
    ? { artifact: true, duration, reason: reasons.join("; ") }
    : { artifact: false, duration };
}
