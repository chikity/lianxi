/**
 * Build src/content/hsk1-words.json and src/content/hanzi.json from
 * CC-CEDICT + the hsk30 package + hanzi-writer-data.
 *
 * Run with: npm run content:build
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { tonesOf, toMarkedPinyin } from "./pinyin";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const CEDICT_PATH = join(repoRoot, "content", "raw", "cedict.txt");
const HSK_PATH = join(repoRoot, "node_modules", "hsk30", "data", "words-2021.json");
const HANZI_DATA_DIR = join(repoRoot, "node_modules", "hanzi-writer-data");
const WORDS_OUT = join(repoRoot, "src", "content", "hsk1-words.json");
const HANZI_OUT = join(repoRoot, "src", "content", "hanzi.json");

const CEDICT_URL =
  "https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz";

type CedictEntry = {
  traditional: string;
  simplified: string;
  pinyinNum: string;
  glosses: string[];
};

type WordRecord = {
  simplified: string;
  traditional: string;
  pinyinNum: string;
  pinyinMarked: string;
  tones: number[];
  definitions: string[];
  hskLevel: number;
  frequencyRank: number | null;
};

type Reading = {
  pinyinNum: string;
  pinyinMarked: string;
  gloss: string[];
};

type CharRecord = {
  char: string;
  traditional: string | null;
  readings: Reading[];
  meanings: string[];
  strokeCount: number;
  strokeData: { strokes: string[]; medians: number[][][] } | null;
  hskMinLevel: number;
};

type HskWordsFile = {
  source: string;
  standard: string;
  entries: Record<string, number>;
};

type StrokeFile = {
  strokes: string[];
  medians: number[][][];
  radStrokes?: number[];
};

const CEDICT_LINE =
  /^(\S+)\s+(\S+)\s+\[([^\]]*)\]\s+\/(.*)\/$/;

/**
 * Hand-checked sense corrections for HSK-1 homographs.
 *
 * hsk30 ships word → level only (no pinyin), so a simplified form with several
 * CEDICT entries is normally resolved by entryPenalty(). These beginner-sense
 * readings are pinned explicitly: the override filters candidates to the given
 * CEDICT pinyin and then applies the normal ranking (some pinyin strings, e.g.
 * zhe5, still have a variant entry and a lexical entry).
 *
 * 地: hsk30/data/chars-2021.json contains only char → level (地 = 1), no
 * pinyin. Every level-1 word containing 地 is the dì reading (地上, 地图,
 * 地方, 地点), and the de5 particle is not a beginner vocabulary sense here.
 */
const HSK1_SENSE_OVERRIDES: Record<string, string> = {
  东西: "dong1 xi5", // thing (not dōngxī "east and west")
  地方: "di4 fang5", // place (not dìfāng "region")
  着: "zhe5", // aspect particle (not zhāo "chess move")
  地: "di4", // ground/earth (not de5 "-ly")
  看: "kan4", // to look at; to see
  说: "shuo1", // to speak; to say
  读: "du2", // to read
  跑: "pao3", // to run
  要: "yao4", // to want; to need
  打: "da3", // to hit; to strike
  吧: "ba5", // modal particle
  几: "ji3", // how many; several
  号: "hao4", // number; day of the month
  告诉: "gao4 su5", // to tell
  多少: "duo1 shao5", // how much; how many
  页: "ye4", // page
  干: "gan4", // to do (matches 干什么-class beginner usage)
  行: "xing2", // OK; to go (not háng "row")
  重: "zhong4", // heavy (重要 is L1)
  正: "zheng4", // straight; just (正在 is L1)
  累: "lei4", // tired
};

/**
 * Promote the first cleaned gloss containing the given substring (case-
 * insensitive) to the front of definitions[]. Table-driven so future gloss
 * corrections are one-line additions; a missing match warns and leaves the
 * CEDICT order unchanged (no glosses are invented).
 */
const HSK1_GLOSS_PROMOTION: Record<string, string> = {
  号: "day of the month", // promote the noun sense (几号 = what date) over the verb senses
  干: "to do", // promote "to do" over "tree trunk"
};

/** Returns the reordered list, or null when no gloss contains the needle. */
function promoteGloss(glosses: string[], needle: string): string[] | null {
  const index = glosses.findIndex((gloss) =>
    gloss.toLowerCase().includes(needle.toLowerCase()),
  );
  if (index === -1) return null;
  if (index === 0) return glosses;
  const reordered = glosses.slice();
  const [promoted] = reordered.splice(index, 1);
  reordered.unshift(promoted);
  return reordered;
}

function parseCedict(text: string): CedictEntry[] {
  const entries: CedictEntry[] = [];
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith("#")) continue;
    const m = CEDICT_LINE.exec(line);
    if (!m) continue;
    const glosses = m[4].split("/").filter((g) => g.length > 0);
    entries.push({
      traditional: m[1],
      simplified: m[2],
      pinyinNum: m[3].trim(),
      glosses,
    });
  }
  return entries;
}

/**
 * A leading parenthetical is only a register/region marker when it is short
 * and contains no spaces, e.g. "(ABC)", "(Tw)", "(sl)", "(coll.)",
 * "(archaic)". Long parentheticals are glosses in their own right
 * (e.g. 了 le5 → "(completed action marker)").
 */
const REGISTER_MARKER =
  /^\((?:[A-Za-z.]{1,12}|Internet slang|bound form)\)\s*/i;

/** Remove register/region markers like "(ABC)", "(Tw)", "(sl)" and "see ..." entries. */
function cleanGlosses(glosses: string[]): string[] {
  const out: string[] = [];
  for (const raw of glosses) {
    let gloss = raw.trim();
    // Markers can be stacked: "(coll.) (Tw) ..."
    let prev = "";
    while (gloss !== prev) {
      prev = gloss;
      gloss = gloss.replace(REGISTER_MARKER, "").trim();
    }
    if (gloss.length === 0) continue;
    // Drop trailing usage examples: 'day of the month (e.g. 七號|七号[qi1 hao4] "the 7th")'
    gloss = gloss.replace(/\s*\(e\.g\..*\)\s*$/i, "").trim();
    if (gloss.length === 0) continue;
    if (/^see\b/i.test(gloss)) continue;
    out.push(gloss);
  }
  return out;
}

/**
 * Rank CEDICT entries for a simplified form so the most lexical reading comes
 * first. CC-CEDICT sorts proper-noun/surname readings (capitalised pinyin)
 * before the common reading, so plain "first entry" would turn 三 into
 * "surname San". Entries are still taken in CEDICT order when they tie.
 */
function entryPenalty(entry: CedictEntry): number {
  const glosses = cleanGlosses(entry.glosses);
  let penalty = 0;
  if (/[A-Z]/.test(entry.pinyinNum)) penalty += 100; // proper noun
  if (glosses.length === 0) return penalty + 50;
  if (glosses.every((g) => /^surname /i.test(g))) penalty += 60;
  if (/^used in /i.test(glosses[0])) penalty += 20;
  if (glosses.every((g) => /\b(?:variant|form) of\b/i.test(g))) penalty += 20;
  if (/^(?:abbr\. for|short name for|short for)/i.test(glosses[0])) {
    penalty += 10;
  }
  // Prefer the modern entry over an archaic-only homograph (后 empress vs 後 after).
  if (entry.glosses.some((g) => /archaic/i.test(g))) penalty += 5;
  // A colloquial-only lead sense is usually a secondary reading (吗 ma2 "what?"
  // vs 吗 ma5, the question particle).
  if (
    entry.glosses.length > 0 &&
    /^\((?:coll\.|dialect|slang|vulgar|derog\.)\)/i.test(entry.glosses[0].trim())
  ) {
    penalty += 10;
  }
  return penalty;
}

/** Stable sort by penalty (C-CEDICT order breaks ties). */
function rankEntries(entries: CedictEntry[]): CedictEntry[] {
  return entries
    .map((entry, index) => ({ entry, index, penalty: entryPenalty(entry) }))
    .sort((a, b) => a.penalty - b.penalty || a.index - b.index)
    .map(({ entry }) => entry);
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function main(): void {
  if (!existsSync(CEDICT_PATH)) {
    throw new Error(
      `[build] missing ${CEDICT_PATH} — run "npm run content:fetch" first.`,
    );
  }

  console.log("[build] parsing CC-CEDICT…");
  const cedict = parseCedict(readFileSync(CEDICT_PATH, "utf8"));
  console.log(`[build] ${cedict.length.toLocaleString()} CEDICT entries`);

  const bySimplified = new Map<string, CedictEntry[]>();
  const singleCharByChar = new Map<string, CedictEntry[]>();
  for (const entry of cedict) {
    const list = bySimplified.get(entry.simplified);
    if (list) list.push(entry);
    else bySimplified.set(entry.simplified, [entry]);

    if (Array.from(entry.simplified).length === 1) {
      const chars = singleCharByChar.get(entry.simplified);
      if (chars) chars.push(entry);
      else singleCharByChar.set(entry.simplified, [entry]);
    }
  }

  const hsk = readJson<HskWordsFile>(HSK_PATH);
  const level1 = Object.entries(hsk.entries)
    .filter(([, level]) => level === 1)
    .map(([word]) => word);
  console.log(
    `[build] hsk30 ${hsk.standard} (${hsk.source}): ${level1.length} level-1 words`,
  );

  const words: WordRecord[] = [];
  const unmatched: string[] = [];
  let ambiguous = 0;

  for (const simplified of level1) {
    const candidates = bySimplified.get(simplified);
    if (!candidates || candidates.length === 0) {
      unmatched.push(simplified);
      continue;
    }
    if (candidates.length > 1) ambiguous += 1;
    // hsk30 ships word→level only (no pinyin), so there is no pinyin to match
    // against. Prefer the most lexical CEDICT reading (see entryPenalty) and
    // fall back to CEDICT order. Hand-checked overrides are applied first.
    const overridePinyin = HSK1_SENSE_OVERRIDES[simplified];
    let entry: CedictEntry;
    if (overridePinyin) {
      const forced = candidates.filter((e) => e.pinyinNum === overridePinyin);
      if (forced.length > 0) {
        entry = rankEntries(forced)[0];
        console.log(
          `[build] sense override ${simplified}: ${candidates[0].pinyinNum} → ${entry.pinyinNum} (${cleanGlosses(entry.glosses)[0] ?? entry.glosses[0] ?? ""})`,
        );
      } else {
        console.warn(
          `[build] override ${simplified} → ${overridePinyin} not found in CEDICT; falling back to ranking`,
        );
        entry = rankEntries(candidates)[0];
      }
    } else {
      entry = rankEntries(candidates)[0];
    }
    let definitions = cleanGlosses(entry.glosses);
    if (definitions.length === 0) definitions = entry.glosses;
    const promoteNeedle = HSK1_GLOSS_PROMOTION[simplified];
    if (promoteNeedle) {
      const promoted = promoteGloss(definitions, promoteNeedle);
      if (promoted === null) {
        console.warn(
          `[build] gloss promotion for ${simplified} ("${promoteNeedle}") found no matching gloss; order unchanged`,
        );
      } else {
        definitions = promoted;
        console.log(
          `[build] gloss promotion ${simplified}: "${promoteNeedle}" → "${promoted[0]}"`,
        );
      }
    }
    words.push({
      simplified,
      traditional: entry.traditional,
      pinyinNum: entry.pinyinNum,
      pinyinMarked: toMarkedPinyin(entry.pinyinNum),
      tones: tonesOf(entry.pinyinNum),
      definitions: definitions.slice(0, 3),
      hskLevel: 1,
      frequencyRank: null,
    });
  }

  if (unmatched.length > 0) {
    console.log(`[build] unmatched words (${unmatched.length}): ${unmatched.join(" ")}`);
  }

  // Character set = union of simplified characters across all level-1 words,
  // including unmatched ones (the character is still part of HSK 1).
  const charSet = new Set<string>();
  for (const word of level1) {
    for (const char of Array.from(word)) charSet.add(char);
  }
  const charsSorted = Array.from(charSet).sort((a, b) =>
    a.codePointAt(0)! - b.codePointAt(0)!,
  );

  const chars: CharRecord[] = [];
  const missingStrokes: string[] = [];
  const noReadings: string[] = [];

  for (const char of charsSorted) {
    const entries = rankEntries(singleCharByChar.get(char) ?? []);

    const readings: Reading[] = [];
    const readingByPinyin = new Map<string, Reading>();
    const traditional: string | null = entries.length > 0 ? entries[0].traditional : null;

    for (const entry of entries) {
      const existing = readingByPinyin.get(entry.pinyinNum);
      const gloss = cleanGlosses(entry.glosses);
      if (existing) {
        for (const g of gloss) {
          if (!existing.gloss.includes(g)) existing.gloss.push(g);
        }
        continue;
      }
      const reading: Reading = {
        pinyinNum: entry.pinyinNum,
        pinyinMarked: toMarkedPinyin(entry.pinyinNum),
        gloss,
      };
      readingByPinyin.set(entry.pinyinNum, reading);
      readings.push(reading);
    }

    if (readings.length === 0) noReadings.push(char);

    const meanings: string[] = [];
    const seenMeanings = new Set<string>();
    outer: for (const reading of readings) {
      for (const gloss of reading.gloss) {
        const short = gloss.split(/\s+/).slice(0, 3).join(" ");
        if (short.length === 0 || seenMeanings.has(short)) continue;
        seenMeanings.add(short);
        meanings.push(short);
        if (meanings.length >= 4) break outer;
      }
    }

    let strokeData: { strokes: string[]; medians: number[][][] } | null = null;
    let strokeCount = 0;
    const strokePath = join(HANZI_DATA_DIR, `${char}.json`);
    if (existsSync(strokePath)) {
      const data = readJson<StrokeFile>(strokePath);
      strokeData = { strokes: data.strokes, medians: data.medians };
      strokeCount = data.strokes.length;
    } else {
      missingStrokes.push(char);
    }

    chars.push({
      char,
      traditional,
      readings,
      meanings,
      strokeCount,
      strokeData,
      hskMinLevel: 1,
    });
  }

  const generatedAt = new Date().toISOString();
  const licenseNotes =
    "CC-CEDICT is licensed CC BY-SA 4.0 (https://www.mdbg.net/chinese/dictionary?page=cedict). " +
    "HSK levels come from the hsk30 npm package (MIT), whose levels are facts from the official " +
    "HSK 3.0 / GF0025-2021 word list. Stroke data comes from hanzi-writer-data (Make Me a Hanzi), " +
    "redistributed under the Arphic Public License. See docs/licenses.md.";

  const wordsFile = {
    _meta: {
      generatedAt,
      sources: {
        cedict: { name: "CC-CEDICT", url: CEDICT_URL, license: "CC BY-SA 4.0" },
        hsk: {
          name: "hsk30 npm package",
          version: "0.1.0",
          file: "data/words-2021.json",
          standard: hsk.standard,
          source: hsk.source,
          license: "MIT",
        },
      },
      counts: {
        words: words.length,
        unmatched: unmatched.length,
        ambiguous,
      },
      licenseNotes,
    },
    words,
  };

  const hanziFile = {
    _meta: {
      generatedAt,
      sources: {
        cedict: { name: "CC-CEDICT", url: CEDICT_URL, license: "CC BY-SA 4.0" },
        strokeData: {
          name: "hanzi-writer-data",
          version: "2.0.1",
          origin: "Make Me a Hanzi",
          license: "Arphic Public License",
        },
      },
      counts: {
        chars: chars.length,
        missingStrokeData: missingStrokes.length,
        noCedictReadings: noReadings.length,
      },
      licenseNotes,
    },
    chars,
  };

  mkdirSync(join(repoRoot, "src", "content"), { recursive: true });
  writeFileSync(WORDS_OUT, `${JSON.stringify(wordsFile, null, 2)}\n`);
  writeFileSync(HANZI_OUT, `${JSON.stringify(hanziFile)}\n`);

  console.log("");
  console.log("[build] === summary ===");
  console.log(
    `[build] words: ${words.length}/${level1.length} matched, ${unmatched.length} unmatched, ${ambiguous} ambiguous (multiple CEDICT entries)`,
  );
  console.log(`[build] chars: ${chars.length} total`);
  console.log(`[build] chars missing stroke data (${missingStrokes.length}): ${missingStrokes.join(" ") || "none"}`);
  console.log(`[build] chars with zero CEDICT single-char readings (${noReadings.length}): ${noReadings.join(" ") || "none"}`);
  console.log(`[build] wrote ${WORDS_OUT}`);
  console.log(`[build] wrote ${HANZI_OUT}`);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exitCode = 1;
}
