/**
 * Aligns a Chinese sentence's word tokens to spans of English words in the
 * sentence translation. Pure and deterministic: no I/O, no randomness.
 *
 * Matching rules:
 * - The translation is whitespace-tokenized; leading/trailing punctuation is
 *   stripped from each English word for comparison, but original indices are
 *   preserved.
 * - A token's gloss is split on `; , / ( )` into lowercased terms.
 * - Multi-word gloss terms ("older brother", "to go to school") are matched
 *   FIRST as exact consecutive English word phrases, preferring spans whose
 *   words are not already used; the token then aligns to the whole span.
 * - Otherwise, single-word rules apply: equality, prefix/word-boundary
 *   containment, and a shared-stem rule ("china" ↔ "chinese"), with a small
 *   irregular map for high-frequency function words ("是" → am/is/are, …).
 * - Greedy first-fit: prefer English words not already used by an earlier
 *   token, then fall back to already-used ones. No forced matches → null.
 */

export type AlignmentToken = {
  word: string;
  gloss: string;
};

export type AlignmentSpan = {
  start: number;
  length: number;
};

const IRREGULAR: Record<string, readonly string[]> = {
  是: ["am", "is", "are", "was", "were", "be"],
  不: ["not", "no", "never"],
  很: ["very", "really"],
  和: ["and"],
  也: ["too", "also", "either"],
  在: ["at", "in", "on"],
  有: ["have", "has", "had"],
};

const EDGE_PUNCTUATION = /^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu;

function tokenizeTranslation(translation: string): string[] {
  const trimmed = translation.trim();
  if (trimmed.length === 0) return [];
  return trimmed
    .split(/\s+/)
    .map((word) => word.replace(EDGE_PUNCTUATION, "").toLowerCase());
}

function glossTerms(gloss: string): string[] {
  return gloss
    .split(/[;,/()]+/)
    .map((term) => term.trim().toLowerCase())
    .filter((term) => term.length > 0);
}

function isAsciiLetter(char: string): boolean {
  return char >= "a" && char <= "z";
}

/**
 * Related-word stem match for cases like "china" ↔ "chinese": both words are
 * at least 4 letters and share a ≥4-letter prefix covering all but at most one
 * character of the shorter word.
 */
function sharesStem(a: string, b: string): boolean {
  if (a.length < 4 || b.length < 4) return false;
  const limit = Math.min(a.length, b.length);
  let prefix = 0;
  while (prefix < limit && a[prefix] === b[prefix]) prefix += 1;
  return prefix >= 4 && prefix >= limit - 1;
}

function containsAtWordBoundary(haystack: string, needle: string): boolean {
  if (needle.length === 0) return false;
  let from = 0;

  while (from <= haystack.length - needle.length) {
    const index = haystack.indexOf(needle, from);
    if (index === -1) return false;

    const before = index === 0 ? "" : haystack[index - 1]!;
    const after =
      index + needle.length >= haystack.length
        ? ""
        : haystack[index + needle.length]!;

    if (!isAsciiLetter(before) && !isAsciiLetter(after)) return true;
    from = index + 1;
  }

  return false;
}

function termMatchesWord(term: string, word: string): boolean {
  if (term.length === 0 || word.length === 0) return false;
  if (term === word) return true;
  // Only multi-character terms/words get containment; this keeps "i" from
  // matching "is" while allowing "china"/"chinese", plurals, and
  // "to watch"/"watch".
  if (term.length >= 2 && word.length >= 2) {
    if (word.startsWith(term) || term.startsWith(word)) return true;
    if (containsAtWordBoundary(term, word)) return true;
    if (containsAtWordBoundary(word, term)) return true;
    if (sharesStem(term, word)) return true;
  }
  return false;
}

function matchesAny(word: string, terms: readonly string[]): boolean {
  return terms.some((term) => termMatchesWord(term, word));
}

/** Find `termWords` as a consecutive run in `englishWords`. */
function findPhraseSpan(
  englishWords: readonly string[],
  termWords: readonly string[],
  used: ReadonlySet<number>,
  requireUnused: boolean,
): AlignmentSpan | null {
  const length = termWords.length;
  if (length === 0) return null;

  for (let start = 0; start + length <= englishWords.length; start += 1) {
    if (requireUnused) {
      let allUnused = true;
      for (let offset = 0; offset < length; offset += 1) {
        if (used.has(start + offset)) {
          allUnused = false;
          break;
        }
      }
      if (!allUnused) continue;
    }

    let matches = true;
    for (let offset = 0; offset < length; offset += 1) {
      if (englishWords[start + offset] !== termWords[offset]) {
        matches = false;
        break;
      }
    }
    if (matches) return { start, length };
  }

  return null;
}

/** Function words never count as a term's contribution to single-word matching. */
const SINGLE_WORD_STOPWORDS = new Set([
  "the", "a", "an", "of", "to", "in", "on", "at", "is", "are", "and", "or",
  "for", "with", "as", "by", "be", "was", "were",
]);

/**
 * Single-word matching pool: single-word terms pass through; multi-word
 * terms contribute their content words only ("to watch" -> "watch";
 * "in the process of" -> "process", never "the"/"of").
 */
function singleWordCandidates(terms: readonly string[]): string[] {
  const out: string[] = [];
  for (const term of terms) {
    if (!term.includes(" ")) {
      out.push(term);
      continue;
    }
    for (const word of term.split(/\s+/)) {
      if (word.length > 0 && !SINGLE_WORD_STOPWORDS.has(word)) {
        out.push(word);
      }
    }
  }
  return out;
}

function findSingleWordSpan(
  englishWords: readonly string[],
  terms: readonly string[],
  used: ReadonlySet<number>,
): AlignmentSpan | null {
  const singleWordTerms = singleWordCandidates(terms);
  for (let index = 0; index < englishWords.length; index += 1) {
    if (!used.has(index) && matchesAny(englishWords[index]!, singleWordTerms)) {
      return { start: index, length: 1 };
    }
  }

  // No reuse: a word already claimed by an earlier token is never matched
  // again. Tokens that would reuse (e.g. the second 在 in 在床上，不在地上,
  // where the translation has only one "on") stay null — partial washes in
  // the renderer instead of all-or-nothing double-coverage failures.

  return null;
}

export function alignTokensToTranslation(
  tokens: readonly AlignmentToken[],
  translation: string,
): (AlignmentSpan | null)[] {
  const englishWords = tokenizeTranslation(translation);
  const used = new Set<number>();

  return tokens.map((token) => {
    const terms = [...glossTerms(token.gloss), ...(IRREGULAR[token.word] ?? [])];

    const phraseTerms = terms
      .map((term) => term.split(/\s+/).filter((part) => part.length > 0))
      .filter((termWords) => termWords.length > 1);

    let span: AlignmentSpan | null = null;

    // Phrase matches always take priority over single-word matches.
    for (const termWords of phraseTerms) {
      span =
        findPhraseSpan(englishWords, termWords, used, true) ??
        findPhraseSpan(englishWords, termWords, used, false);
      if (span) break;
    }

    if (!span) {
      span = findSingleWordSpan(englishWords, terms, used);
    }

    if (span) {
      for (let offset = 0; offset < span.length; offset += 1) {
        used.add(span.start + offset);
      }
    }

    return span;
  });
}
