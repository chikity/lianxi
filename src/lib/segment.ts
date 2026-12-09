export type SegmentToken = {
  token: string;
  known: boolean;
};

/**
 * Maximum-forward-match segmentation.
 *
 * The dictionary is indexed by code-point length once per call, then each
 * position tries lengths longest-first. Matched dictionary words become
 * `{ known: true }` tokens; any character that starts no match becomes a
 * single-character `{ known: false }` token. Empty input yields `[]`.
 */
export function segment(text: string, dictionary: Set<string>): SegmentToken[] {
  if (text.length === 0) return [];

  const byLength = new Map<number, Set<string>>();
  let maxLength = 0;

  for (const entry of dictionary) {
    if (entry.length === 0) continue;
    const length = Array.from(entry).length;
    let bucket = byLength.get(length);
    if (!bucket) {
      bucket = new Set<string>();
      byLength.set(length, bucket);
    }
    bucket.add(entry);
    if (length > maxLength) maxLength = length;
  }

  const lengths: number[] = [];
  for (let length = maxLength; length >= 1; length -= 1) {
    if (byLength.has(length)) lengths.push(length);
  }

  const chars = Array.from(text);
  const tokens: SegmentToken[] = [];
  let index = 0;

  while (index < chars.length) {
    let matched: string | null = null;

    for (const length of lengths) {
      if (index + length > chars.length) continue;
      const candidate = chars.slice(index, index + length).join("");
      if (byLength.get(length)?.has(candidate)) {
        matched = candidate;
        break;
      }
    }

    if (matched !== null) {
      tokens.push({ token: matched, known: true });
      index += Array.from(matched).length;
    } else {
      tokens.push({ token: chars[index]!, known: false });
      index += 1;
    }
  }

  return tokens;
}
