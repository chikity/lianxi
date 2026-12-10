/**
 * Build src/content/hsk1-words.json, hsk23-words.json, hsk49-words.json,
 * src/content/hanzi.json, src/content/sentences.json and
 * src/content/t2s-chars.json from CC-CEDICT + the hsk30 package +
 * hanzi-writer-data + hsk-sentences-audio.
 *
 * Scope: HSK 3.0 / GF0025-2021 levels 1–9 (hsk30 encodes the 7–9 band as 7).
 *   - hsk1-words.json: level 1 only (historical filename, unchanged scope)
 *   - hsk23-words.json: levels 2–3
 *   - hsk49-words.json: levels 4–9 (hsk30 levels 4–7)
 *   - hanzi.json: union of characters across all levels
 *   - sentences.json: all sentence-bank levels (1–9)
 *   - t2s-chars.json: traditional→simplified single-char hints from word pairs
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
const SENTENCES_SOURCE_PATH = join(
  repoRoot,
  "node_modules",
  "hsk-sentences-audio",
  "data",
  "sentences.json",
);
const WORDS1_OUT = join(repoRoot, "src", "content", "hsk1-words.json");
const WORDS23_OUT = join(repoRoot, "src", "content", "hsk23-words.json");
const WORDS49_OUT = join(repoRoot, "src", "content", "hsk49-words.json");
const HANZI_OUT = join(repoRoot, "src", "content", "hanzi.json");
const SENTENCES_OUT = join(repoRoot, "src", "content", "sentences.json");
const T2S_OUT = join(repoRoot, "src", "content", "t2s-chars.json");

/**
 * HSK 3.0 "up to level 9". hsk30's words-2021.json uses levels 1–6 plus a
 * single 7–9 band encoded as 7, so filtering ≤9 keeps every entry.
 */
const MAX_HSK_LEVEL = 9;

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

type T2SConflict = {
  traditional: string;
  chosen: string;
  candidates: { simplified: string; count: number }[];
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

/** Raw record from hsk-sentences-audio/data/sentences.json. */
type SourceSentence = {
  id: string;
  hsk_level: number;
  topic?: string | null;
  sentence_type?: string | null;
  chinese: string;
  traditional?: string | null;
  pinyin?: string | null;
  pinyin_numbered?: string | null;
  translation?: { en?: string | null } | null;
  tokens?: { word: string; pinyin?: string | null; gloss_en?: string | null }[];
  grammar_points?: string[];
  audio?: { normal?: string | null; slow?: string | null } | null;
};

type SentenceToken = { word: string; pinyin: string; gloss: string };

type SentenceRecord = {
  id: string;
  hskLevel: number;
  topic: string | null;
  sentenceType: string | null;
  chinese: string;
  traditional: string;
  pinyinMarked: string;
  pinyinNumbered: string;
  translationEn: string;
  tokens: SentenceToken[];
  grammarPoints: string[];
  audioNormal: string | null;
  audioSlow: string | null;
  /**
   * Unique simplified token forms that exactly match a words-table row.
   * The content file stays DB-ID-free (portable across fresh databases);
   * import-content.ts resolves these keys to words.id.
   */
  wordLinks: string[];
};

const CEDICT_LINE =
  /^(\S+)\s+(\S+)\s+\[([^\]]*)\]\s+\/(.*)\/$/;

/**
 * Hand-checked sense corrections for beginner homographs (applied to every
 * level 1–9 word that hits them).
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
const HSK_SENSE_OVERRIDES: Record<string, string> = {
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

  // HSK 2–3 homographs (same table applies at every level ≤3)
  便宜: "pian2 yi5", // cheap (not biànyí convenient)
  大夫: "dai4 fu5", // doctor (not dàfū imperial official)
  好处: "hao3 chu5", // benefit
  故事: "gu4 shi5", // story (not gùshì old practice)
  汤: "tang1", // soup (not shāng rushing current)
  生意: "sheng1 yi5", // business
  本事: "ben3 shi5", // ability
  重点: "zhong4 dian3", // important point
  结果: "jie2 guo3", // result (not jiēguǒ bear fruit)
  胖: "pang4", // fat (not pán archaic)
  脏: "zang1", // dirty (not zàng viscera)
  骑: "qi2", // to ride (not jì mounted soldier)
  鸟: "niao3", // bird (not the vulgar diǎo variant)
  弄: "nong4", // to do; handle (not lòng lane)
  强: "qiang2", // strong (not jiàng stubborn)
  场: "chang3", // field; venue (not cháng threshing floor)
  追: "zhui1", // to chase (not duī sculpt)
  约: "yue1", // appointment; approximately (not yāo weigh)
  更: "geng4", // more; even more (not gēng to change)

  // HSK 4–9 homographs (same table applies at every level 1–9)
  佛: "Fo2", // Buddha (not fú head ornament)
  作: "zuo4", // to do (not zuō worker)
  刺: "ci4", // thorn; to pierce (not cī whoosh)
  创: "chuang4", // to initiate; create (not chuāng a wound)
  卷子: "juan4 zi5", // test paper (not juǎnzi steamed roll)
  令: "ling4", // to order (not lǐng a ream)
  价: "jia4", // price; value (not jiè messenger)
  人家: "ren2 jia5", // other people (not rénjiā household)
  下调: "xia4 tiao2", // adjust downwards (not xiàdiào demote)
  下场: "xia4 chang5", // fate; outcome (not xiàchǎng leave the stage)
  倒车: "dao4 che1", // reverse a vehicle (not dǎochē change buses)
  出息: "chu1 xi5", // future prospects (not chūxī yield interest)
  分量: "fen4 liang5", // quantity; weight (not fēnliàng vector component)
  买卖: "mai3 mai5", // purchase and sale; transaction (not mǎimài buy and sell)
  公道: "gong1 dao5", // fair; equitable (not gōngdào justice)
};

/**
 * Traditional-form discriminator for same-pinyin homographs where the entry
 * choice cannot be made by pinyin alone. For these words, prefer the CEDICT
 * entry whose pinyin AND traditional form both match; fall back to the normal
 * ranking when no such entry exists. This is why the table carries the
 * traditional character explicitly instead of just a pinyin string.
 */
const HSK_TRADITIONAL_OVERRIDES: Record<
  string,
  { pinyinNum: string; traditional: string }
> = {
  当: { pinyinNum: "dang1", traditional: "當" }, // to be / act as (not 噹 onomatopoeia)
  台: { pinyinNum: "tai2", traditional: "臺" }, // platform; classifier (not 台 classical "you")
  周: { pinyinNum: "zhou1", traditional: "週" }, // week (not 周 "circuit")
  云: { pinyinNum: "yun2", traditional: "雲" }, // cloud (not 云 classical "to say")
  钟: { pinyinNum: "zhong1", traditional: "鐘" }, // clock/bell (not 鍾 goblet)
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
  质量: "quality", // promote the beginner sense over the physics "mass" gloss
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

/**
 * Derive a traditional→simplified single-character map from the word pairs.
 *
 * Every HSK word contributes one vote per distinct traditional character for
 * the corresponding simplified character. Identity pairs participate in the
 * vote so a character that is usually already simplified is not rewritten
 * just because one variant word maps it elsewhere. The winning candidate is
 * chosen by word-pair frequency; ties go to the first-seen candidate. Identity
 * winners are omitted from the emitted map.
 */
function buildT2SChars(words: readonly WordRecord[]): {
  map: Record<string, string>;
  conflicts: T2SConflict[];
  mismatchedPairs: number;
} {
  const candidatesByTraditional = new Map<
    string,
    Map<string, number>
  >();
  let mismatchedPairs = 0;

  for (const word of words) {
    const traditional = Array.from(word.traditional);
    const simplified = Array.from(word.simplified);
    if (traditional.length !== simplified.length) {
      mismatchedPairs += 1;
      continue;
    }

    const seenInWord = new Set<string>();
    for (let index = 0; index < traditional.length; index += 1) {
      const traditionalChar = traditional[index];
      const simplifiedChar = simplified[index];
      if (traditionalChar === undefined || simplifiedChar === undefined) {
        continue;
      }
      if (seenInWord.has(traditionalChar)) continue;
      seenInWord.add(traditionalChar);

      const candidates =
        candidatesByTraditional.get(traditionalChar) ??
        new Map<string, number>();
      candidates.set(
        simplifiedChar,
        (candidates.get(simplifiedChar) ?? 0) + 1,
      );
      candidatesByTraditional.set(traditionalChar, candidates);
    }
  }

  const unsortedMap: Record<string, string> = {};
  const conflicts: T2SConflict[] = [];

  for (const [traditional, candidates] of candidatesByTraditional) {
    let chosen = "";
    let chosenCount = -1;
    for (const [simplified, count] of candidates) {
      if (count > chosenCount) {
        chosen = simplified;
        chosenCount = count;
      }
    }
    if (chosen.length === 0) continue;

    if (chosen !== traditional) {
      unsortedMap[traditional] = chosen;
    }

    if (candidates.size > 1) {
      const ranked = [...candidates.entries()]
        .map(([simplified, count]) => ({ simplified, count }))
        .sort(
          (a, b) =>
            b.count - a.count ||
            (a.simplified.codePointAt(0) ?? 0) -
              (b.simplified.codePointAt(0) ?? 0),
        );
      conflicts.push({ traditional, chosen, candidates: ranked });
    }
  }

  const map: Record<string, string> = {};
  for (const traditional of Object.keys(unsortedMap).sort(
    (a, b) =>
      (a.codePointAt(0) ?? 0) - (b.codePointAt(0) ?? 0),
  )) {
    const simplified = unsortedMap[traditional];
    if (simplified !== undefined) map[traditional] = simplified;
  }

  return { map, conflicts, mismatchedPairs };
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
  const targets = Object.entries(hsk.entries)
    .filter(([, level]) => level >= 1 && level <= MAX_HSK_LEVEL)
    .map(([simplified, hskLevel]) => ({ simplified, hskLevel }));
  console.log(
    `[build] hsk30 ${hsk.standard} (${hsk.source}): ${targets.length} level 1–${MAX_HSK_LEVEL} words`,
  );

  const words: WordRecord[] = [];
  const unmatched: { simplified: string; hskLevel: number }[] = [];
  const targetCountByLevel: Record<number, number> = {};
  const ambiguousByLevel: Record<number, number> = {};

  for (const { simplified, hskLevel } of targets) {
    targetCountByLevel[hskLevel] = (targetCountByLevel[hskLevel] ?? 0) + 1;
    const candidates = bySimplified.get(simplified);
    if (!candidates || candidates.length === 0) {
      unmatched.push({ simplified, hskLevel });
      continue;
    }
    if (candidates.length > 1) {
      ambiguousByLevel[hskLevel] = (ambiguousByLevel[hskLevel] ?? 0) + 1;
    }
    // hsk30 ships word→level only (no pinyin), so there is no pinyin to match
    // against. Prefer the most lexical CEDICT reading (see entryPenalty) and
    // fall back to CEDICT order. Hand-checked overrides are applied first.
    const traditionalOverride = HSK_TRADITIONAL_OVERRIDES[simplified];
    const overridePinyin = HSK_SENSE_OVERRIDES[simplified];
    let entry: CedictEntry | null = null;

    if (traditionalOverride) {
      const matched = candidates.find(
        (e) =>
          e.pinyinNum === traditionalOverride.pinyinNum &&
          e.traditional === traditionalOverride.traditional,
      );
      if (matched) {
        entry = matched;
        console.log(
          `[build] traditional override ${simplified}: ${candidates[0].traditional}/${candidates[0].pinyinNum} → ${matched.traditional}/${matched.pinyinNum} (${cleanGlosses(matched.glosses)[0] ?? matched.glosses[0] ?? ""})`,
        );
      } else {
        console.warn(
          `[build] traditional override ${simplified} → ${traditionalOverride.traditional}/${traditionalOverride.pinyinNum} not found in CEDICT; falling back to ranking`,
        );
      }
    }

    if (!entry && overridePinyin) {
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
      }
    }

    if (!entry) entry = rankEntries(candidates)[0];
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
      hskLevel,
      frequencyRank: null,
    });
  }

  const words1 = words.filter((w) => w.hskLevel === 1);
  const words23 = words.filter((w) => w.hskLevel === 2 || w.hskLevel === 3);
  const words49 = words.filter((w) => w.hskLevel >= 4);

  if (unmatched.length > 0) {
    const names = unmatched.map((u) => u.simplified);
    console.log(
      `[build] unmatched words: ${unmatched.length}` +
        (names.length <= 20
          ? ` (${names.join(" ")})`
          : ` (first 15: ${names.slice(0, 15).join(" ")})`),
    );
  }

  // Sentence bank: hsk-sentences-audio records for levels 1–9. Token words are
  // linked to the dictionary by exact simplified match; unmatched tokens stay
  // in tokens[] but are omitted from wordLinks.
  const vocab = new Set(words.map((w) => w.simplified));
  const sourceSentences = readJson<SourceSentence[]>(SENTENCES_SOURCE_PATH);
  const selectedSentences = sourceSentences.filter(
    (s) => s.hsk_level >= 1 && s.hsk_level <= MAX_HSK_LEVEL,
  );
  const sentencesByLevel: Record<number, number> = {};
  const sentenceAnomalies = {
    emptyChinese: 0,
    missingTranslation: 0,
    missingTraditional: 0,
    missingPinyin: 0,
    missingNumbered: 0,
    missingTokens: 0,
    missingTokenFields: 0,
  };
  let totalTokens = 0;
  let matchedTokenOccurrences = 0;
  let linkPairs = 0;
  const distinctLinkedWords = new Set<string>();

  const sentenceRecords: SentenceRecord[] = selectedSentences.map((source) => {
    sentencesByLevel[source.hsk_level] =
      (sentencesByLevel[source.hsk_level] ?? 0) + 1;
    if (!source.chinese || source.chinese.trim().length === 0) {
      sentenceAnomalies.emptyChinese += 1;
    }
    const translationEn = source.translation?.en ?? "";
    if (translationEn.trim().length === 0) {
      sentenceAnomalies.missingTranslation += 1;
    }
    if (!source.traditional) sentenceAnomalies.missingTraditional += 1;
    if (!source.pinyin) sentenceAnomalies.missingPinyin += 1;
    if (!source.pinyin_numbered) sentenceAnomalies.missingNumbered += 1;
    const sourceTokens = source.tokens ?? [];
    if (sourceTokens.length === 0) sentenceAnomalies.missingTokens += 1;

    const links = new Set<string>();
    const tokens: SentenceToken[] = sourceTokens.map((token) => {
      totalTokens += 1;
      if (!token.word || !token.pinyin || !token.gloss_en) {
        sentenceAnomalies.missingTokenFields += 1;
      }
      if (token.word && vocab.has(token.word)) {
        matchedTokenOccurrences += 1;
        links.add(token.word);
        distinctLinkedWords.add(token.word);
      }
      return {
        word: token.word ?? "",
        pinyin: token.pinyin ?? "",
        gloss: token.gloss_en ?? "",
      };
    });
    linkPairs += links.size;

    return {
      id: source.id,
      hskLevel: source.hsk_level,
      topic: source.topic ?? null,
      sentenceType: source.sentence_type ?? null,
      chinese: source.chinese,
      traditional: source.traditional ?? "",
      pinyinMarked: source.pinyin ?? "",
      pinyinNumbered: source.pinyin_numbered ?? "",
      translationEn,
      tokens,
      grammarPoints: source.grammar_points ?? [],
      audioNormal: source.audio?.normal ?? null,
      audioSlow: source.audio?.slow ?? null,
      wordLinks: Array.from(links),
    };
  });

  console.log(
    `[build] sentences: ${sentenceRecords.length} level 1–${MAX_HSK_LEVEL} (` +
      Object.keys(sentencesByLevel)
        .map(Number)
        .sort((a, b) => a - b)
        .map((level) => `${level}=${sentencesByLevel[level] ?? 0}`)
        .join(", ") +
      `), ${linkPairs} links to ${distinctLinkedWords.size} distinct words`,
  );
  if (Object.values(sentenceAnomalies).some((n) => n > 0)) {
    console.log(
      `[build] sentence anomalies: ${JSON.stringify(sentenceAnomalies)}`,
    );
  } else {
    console.log("[build] sentence anomalies: none");
  }

  // Character set = union of simplified characters across all level ≤3 words,
  // including unmatched ones. hskMinLevel = lowest level whose words use it.
  const charMinLevel = new Map<string, number>();
  for (const { simplified, hskLevel } of targets) {
    for (const char of Array.from(simplified)) {
      const current = charMinLevel.get(char);
      if (current === undefined || hskLevel < current) {
        charMinLevel.set(char, hskLevel);
      }
    }
  }
  const charsSorted = Array.from(charMinLevel.keys()).sort((a, b) =>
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
      hskMinLevel: charMinLevel.get(char) ?? 1,
    });
  }

  const generatedAt = new Date().toISOString();
  const licenseNotes =
    "CC-CEDICT is licensed CC BY-SA 4.0 (https://www.mdbg.net/chinese/dictionary?page=cedict). " +
    "HSK levels come from the hsk30 npm package (MIT), whose levels are facts from the official " +
    "HSK 3.0 / GF0025-2021 word list. Stroke data comes from hanzi-writer-data (Make Me a Hanzi), " +
    "redistributed under the Arphic Public License. See docs/licenses.md.";

  const t2s = buildT2SChars(words);
  const t2sFile = {
    _meta: {
      generatedAt,
      scope:
        "Traditional→simplified single-character hints derived from the HSK word pair table; identity mappings are excluded",
      source:
        "simplified/traditional pairs in hsk1-words.json, hsk23-words.json and hsk49-words.json",
      resolution:
        "highest word-pair frequency; ties go to the first-seen simplified candidate; identity pairs vote but never appear in the map",
      counts: {
        chars: Object.keys(t2s.map).length,
        words: words.length,
        conflicts: t2s.conflicts.length,
        mismatchedPairs: t2s.mismatchedPairs,
      },
      licenseNotes,
    },
    map: t2s.map,
    conflicts: t2s.conflicts,
  };

  const wordsByLevel: Record<number, number> = {};
  for (const word of words) {
    wordsByLevel[word.hskLevel] = (wordsByLevel[word.hskLevel] ?? 0) + 1;
  }
  const unmatchedByLevel: Record<number, number> = {};
  for (const word of unmatched) {
    unmatchedByLevel[word.hskLevel] = (unmatchedByLevel[word.hskLevel] ?? 0) + 1;
  }
  const charsByMinLevel: Record<number, number> = {};
  for (const record of chars) {
    charsByMinLevel[record.hskMinLevel] =
      (charsByMinLevel[record.hskMinLevel] ?? 0) + 1;
  }

  const sources = {
    cedict: { name: "CC-CEDICT", url: CEDICT_URL, license: "CC BY-SA 4.0" },
    hsk: {
      name: "hsk30 npm package",
      version: "0.1.0",
      file: "data/words-2021.json",
      standard: hsk.standard,
      source: hsk.source,
      license: "MIT",
    },
  };

  const wordLevels = Object.keys(wordsByLevel)
    .map(Number)
    .sort((a, b) => a - b);
  const words49ByLevel: Record<number, number> = {};
  for (const level of wordLevels) {
    if (level >= 4) words49ByLevel[level] = wordsByLevel[level] ?? 0;
  }
  const unmatched49 = wordLevels
    .filter((level) => level >= 4)
    .reduce((sum, level) => sum + (unmatchedByLevel[level] ?? 0), 0);
  const ambiguous49 = wordLevels
    .filter((level) => level >= 4)
    .reduce((sum, level) => sum + (ambiguousByLevel[level] ?? 0), 0);

  const charsByMinLevelMeta: Record<number, number> = {};
  for (const level of Object.keys(charsByMinLevel)
    .map(Number)
    .sort((a, b) => a - b)) {
    charsByMinLevelMeta[level] = charsByMinLevel[level] ?? 0;
  }

  const sentencesByLevelMeta: Record<number, number> = {};
  for (const level of Object.keys(sentencesByLevel)
    .map(Number)
    .sort((a, b) => a - b)) {
    sentencesByLevelMeta[level] = sentencesByLevel[level] ?? 0;
  }

  const hsk1File = {
    _meta: {
      generatedAt,
      scope:
        "HSK 3.0 / GF0025-2021 level 1 only (this historical filename is level 1; levels 2–3 live in hsk23-words.json and 4–9 in hsk49-words.json)",
      sources,
      counts: {
        words: words1.length,
        unmatched: unmatchedByLevel[1] ?? 0,
        ambiguous: ambiguousByLevel[1] ?? 0,
      },
      licenseNotes,
    },
    words: words1,
  };

  const hsk23File = {
    _meta: {
      generatedAt,
      scope:
        "HSK 3.0 / GF0025-2021 levels 2–3 (hskLevel distinguishes them; level 1 lives in hsk1-words.json, levels 4–9 in hsk49-words.json)",
      levels: [2, 3],
      sources,
      counts: {
        words: words23.length,
        byLevel: {
          2: wordsByLevel[2] ?? 0,
          3: wordsByLevel[3] ?? 0,
        },
        unmatched: (unmatchedByLevel[2] ?? 0) + (unmatchedByLevel[3] ?? 0),
        ambiguous: (ambiguousByLevel[2] ?? 0) + (ambiguousByLevel[3] ?? 0),
      },
      licenseNotes,
    },
    words: words23,
  };

  const hsk49File = {
    _meta: {
      generatedAt,
      scope:
        "HSK 3.0 / GF0025-2021 levels 4–9 (hsk30 encodes the 7–9 band as level 7; hskLevel distinguishes rows)",
      levels: wordLevels.filter((level) => level >= 4),
      sources,
      counts: {
        words: words49.length,
        byLevel: words49ByLevel,
        unmatched: unmatched49,
        ambiguous: ambiguous49,
      },
      licenseNotes,
    },
    words: words49,
  };

  const hanziFile = {
    _meta: {
      generatedAt,
      scope: "Characters used by HSK 3.0 / GF0025-2021 levels 1–9",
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
        byHskMinLevel: charsByMinLevelMeta,
        missingStrokeData: missingStrokes.length,
        noCedictReadings: noReadings.length,
      },
      licenseNotes,
    },
    chars,
  };

  const sentencesFile = {
    _meta: {
      generatedAt,
      scope: `hsk-sentences-audio records with hsk_level 1–${MAX_HSK_LEVEL} (all sentence-bank levels; level 7 = 7–9 band)`,
      source: {
        name: "hsk-sentences-audio",
        version: "1.2.2",
        file: "data/sentences.json",
        license: "CC-BY-SA-4.0",
        url: "https://github.com/no7z/hsk-sentences-audio",
      },
      counts: {
        sentences: sentenceRecords.length,
        byLevel: sentencesByLevelMeta,
        tokens: totalTokens,
        matchedTokenOccurrences,
        unlinkedTokenOccurrences: totalTokens - matchedTokenOccurrences,
        links: linkPairs,
        distinctLinkedWords: distinctLinkedWords.size,
      },
      wordLinks:
        "per-sentence unique simplified token forms that exactly match a words-table row; import-content.ts resolves them to words.id (the content file stays DB-ID-free)",
      anomalies: sentenceAnomalies,
      licenseNotes:
        "Sentence dataset is CC-BY-SA-4.0; the hsk-sentences-audio loader code is MIT. " +
        "See node_modules/hsk-sentences-audio/LICENSE and the upstream ATTRIBUTION.md.",
    },
    sentences: sentenceRecords,
  };

  mkdirSync(join(repoRoot, "src", "content"), { recursive: true });
  writeFileSync(WORDS1_OUT, `${JSON.stringify(hsk1File, null, 2)}\n`);
  writeFileSync(WORDS23_OUT, `${JSON.stringify(hsk23File, null, 2)}\n`);
  writeFileSync(WORDS49_OUT, `${JSON.stringify(hsk49File, null, 2)}\n`);
  writeFileSync(HANZI_OUT, `${JSON.stringify(hanziFile)}\n`);
  writeFileSync(SENTENCES_OUT, `${JSON.stringify(sentencesFile)}\n`);
  writeFileSync(T2S_OUT, `${JSON.stringify(t2sFile, null, 2)}\n`);

  console.log("");
  console.log("[build] === summary ===");
  for (const level of wordLevels) {
    console.log(
      `[build] level ${level}: ${wordsByLevel[level] ?? 0}/${targetCountByLevel[level] ?? 0} matched, ` +
        `${unmatchedByLevel[level] ?? 0} unmatched, ${ambiguousByLevel[level] ?? 0} ambiguous`,
    );
  }
  console.log(
    `[build] candidates: ${words.length}/${targets.length} matched, ${unmatched.length} unmatched`,
  );
  console.log(
    `[build] chars: ${chars.length} total (hskMinLevel ${Object.entries(charsByMinLevelMeta)
      .map(([level, count]) => `${level}=${count}`)
      .join(", ")})`,
  );
  console.log(`[build] chars missing stroke data (${missingStrokes.length}): ${missingStrokes.join(" ") || "none"}`);
  console.log(`[build] chars with zero CEDICT single-char readings (${noReadings.length}): ${noReadings.join(" ") || "none"}`);
  console.log(
    `[build] sentences total: ${sentenceRecords.length} (links=${linkPairs}, distinct words=${distinctLinkedWords.size}, unlinked token occurrences=${totalTokens - matchedTokenOccurrences})`,
  );
  console.log(
    `[build] t2s chars: ${Object.keys(t2s.map).length} unique (${t2s.conflicts.length} conflicts, ${t2s.mismatchedPairs} mismatched word pairs)`,
  );
  for (const conflict of t2s.conflicts) {
    console.log(
      `[build] t2s conflict ${conflict.traditional} → ${conflict.chosen}: ` +
        conflict.candidates
          .map((candidate) => `${candidate.simplified}=${candidate.count}`)
          .join(", "),
    );
  }
  console.log(`[build] wrote ${WORDS1_OUT}`);
  console.log(`[build] wrote ${WORDS23_OUT}`);
  console.log(`[build] wrote ${WORDS49_OUT}`);
  console.log(`[build] wrote ${HANZI_OUT}`);
  console.log(`[build] wrote ${SENTENCES_OUT}`);
  console.log(`[build] wrote ${T2S_OUT}`);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exitCode = 1;
}
