import { readFile, rename, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";

import type { AudioTriageVerdict } from "@/components/audio-triage/types";

export const AUDIO_ROOT = path.join(process.cwd(), "public", "audio");
export const MANIFEST_PATH = path.join(AUDIO_ROOT, "manifest.json");

export interface ManifestEntry {
  file: string;
  pinyin: string;
  hsk: number;
}

interface ManifestMeta {
  levels?: number[];
  [key: string]: unknown;
}

export interface AudioManifest {
  _meta: ManifestMeta;
  [term: string]: ManifestEntry | ManifestMeta;
}

function isManifestEntry(value: unknown): value is ManifestEntry {
  return (
    typeof value === "object" &&
    value !== null &&
    "file" in value &&
    typeof (value as { file?: unknown }).file === "string" &&
    "pinyin" in value &&
    typeof (value as { pinyin?: unknown }).pinyin === "string" &&
    "hsk" in value &&
    typeof (value as { hsk?: unknown }).hsk === "number"
  );
}

export async function readManifest(): Promise<AudioManifest> {
  return JSON.parse(await readFile(MANIFEST_PATH, "utf8")) as AudioManifest;
}

/** Atomic-ish read-modify-write so a crash cannot leave a partial manifest. */
export async function writeManifest(manifest: AudioManifest): Promise<void> {
  const temp = `${MANIFEST_PATH}.${randomUUID()}.tmp`;
  await writeFile(temp, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  await rename(temp, MANIFEST_PATH);
}

export function manifestEntryFor(
  manifest: AudioManifest,
  simplified: string,
): ManifestEntry | null {
  const entry = manifest[simplified];
  return isManifestEntry(entry) ? entry : null;
}

export function removeManifestTerm(
  manifest: AudioManifest,
  simplified: string,
): boolean {
  if (manifestEntryFor(manifest, simplified) === null) return false;
  delete manifest[simplified];
  return true;
}

export function putManifestTerm(
  manifest: AudioManifest,
  simplified: string,
  entry: ManifestEntry,
): void {
  manifest[simplified] = entry;
  const levels = Array.isArray(manifest._meta.levels)
    ? manifest._meta.levels
    : [];
  if (!levels.includes(entry.hsk)) {
    manifest._meta.levels = [...levels, entry.hsk].sort((a, b) => a - b);
  }
}

/** Voice rule documented in manifest._meta.voices.rule. */
export function voiceForWord(wordId: number): {
  gender: "female" | "male";
  id: string;
} {
  return wordId % 2 === 1
    ? { gender: "female", id: "lianxi-slow" }
    : { gender: "male", id: "lianxi-m-pod" };
}

export function manifestFileFor(wordId: number, hskLevel: number): string {
  return `l${hskLevel}/${wordId}.mp3`;
}

export function applyVerdictToManifest(
  manifest: AudioManifest,
  word: {
    id: number;
    simplified: string;
    pinyinMarked: string;
    hskLevel: number;
  },
  verdict: AudioTriageVerdict,
): boolean {
  if (verdict === "fail") {
    return removeManifestTerm(manifest, word.simplified);
  }

  putManifestTerm(manifest, word.simplified, {
    file: manifestFileFor(word.id, word.hskLevel),
    pinyin: word.pinyinMarked,
    hsk: word.hskLevel,
  });
  return true;
}
