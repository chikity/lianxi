/**
 * Quiz queue construction. Pure: callers supply the due reviews, candidate new
 * terms and user settings; this module returns the ordered queue.
 */

export interface DueTerm {
  termId: number;
  vector: string;
  level: number;
  dueAt: Date;
}

export interface NewTerm {
  termId: number;
  vector: string;
}

export type NewTermOrder = "list" | "random" | "reverse";

export interface QueueSettings {
  quizSize: number;
  newPerQuiz: number;
  maxNewPerDay: number;
  pace: "relaxed" | "normal" | "review_only";
  reviewsFirst: boolean;
  /** How the capped new-term selection is ordered. Default "list". */
  newTermOrder?: NewTermOrder;
  /** Maximum borrowed due reviews appended from other schedules. Default 0. */
  mixInMax?: number;
}

export interface QueueItem {
  kind: "review" | "new";
  termId: number;
  vector: string;
  level: number;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithSeed<T>(items: readonly T[], seed: number): T[] {
  const copy = [...items];
  const random = mulberry32(seed);

  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const current = copy[i];
    const swap = copy[j];
    if (current === undefined || swap === undefined) continue;
    copy[i] = swap;
    copy[j] = current;
  }

  return copy;
}

function orderNewTerms(
  newTerms: readonly NewTerm[],
  order: NewTermOrder = "list",
  seed?: number,
): NewTerm[] {
  switch (order) {
    case "reverse":
      return [...newTerms].reverse();
    case "random":
      // No seed → identity order. This is a test-only convenience; production
      // callers should always pass a seed to keep e2e runs deterministic.
      return seed === undefined
        ? [...newTerms]
        : shuffleWithSeed(newTerms, seed);
    case "list":
    default:
      return [...newTerms];
  }
}

/**
 * Build one quiz queue.
 *
 * Rules:
 * 1. Reviews are sorted by mastery level ascending, then dueAt ascending.
 * 2. New terms are taken in the order selected by `newTermOrder` (default
 *    "list"). The cap is computed first; "reverse" reverses the supplied list
 *    before the cap is applied, so it selects from the newest end. "random"
 *    uses a seeded deterministic shuffle; without `seed`, order is unchanged.
 * 3. newAllowance = min(newPerQuiz, max(0, maxNewPerDay − newIntroducedToday)).
 * 4. pace "review_only" never introduces new terms.
 * 5. If reviewsFirst is true and due.length >= quizSize, every slot goes to
 *    reviews and no new terms are added.
 * 6. Otherwise reviews come first, then new terms fill the remaining slots
 *    until quizSize is reached. New terms are capped by newAllowance.
 * 7. The result is capped at quizSize items.
 * 8. When reviewsFirst leaves capacity (the same condition that permits new
 *    terms), up to `mixInMax` borrowed due reviews from `mixInDue` are appended
 *    after all of the schedule's own terms. Mix-in only uses leftover quiz
 *    capacity: it never displaces own terms or extends the quiz beyond
 *    quizSize. Borrowed items keep their own vector/level and are not subject
 *    to new-term caps. In review_only pace this still works because borrowed
 *    terms are reviews, not new-term introductions.
 *
 * Note on rule 5: when due.length >= quizSize the review block already fills
 * the queue, so new terms could not fit regardless. The branch is still kept
 * explicit to guarantee the product rule, and reviewsFirst=false behaves the
 * same way under the "reviews first" ordering in rule 6.
 */
export function buildQueue(input: {
  due: DueTerm[];
  newTerms: NewTerm[];
  settings: QueueSettings;
  newIntroducedToday: number;
  /** Borrowed due reviews from other schedules, already filtered/excluded. */
  mixInDue?: DueTerm[];
  /** Seed for deterministic `newTermOrder: "random"`. */
  seed?: number;
}): QueueItem[] {
  const { due, newTerms, settings, newIntroducedToday } = input;
  const quizSize = Math.max(0, Math.trunc(settings.quizSize));

  const reviews = due
    .slice()
    .sort(
      (a, b) =>
        a.level - b.level || a.dueAt.getTime() - b.dueAt.getTime(),
    );

  const selectedReviews = reviews.slice(0, Math.min(reviews.length, quizSize));

  const newAllowance =
    settings.pace === "review_only"
      ? 0
      : Math.max(
          0,
          Math.min(
            settings.newPerQuiz,
            Math.max(0, settings.maxNewPerDay - newIntroducedToday),
          ),
        );

  const slotsForNew =
    settings.reviewsFirst && due.length >= quizSize
      ? 0
      : Math.max(0, quizSize - selectedReviews.length);

  const newCount = Math.min(
    newAllowance,
    newTerms.length,
    slotsForNew,
  );
  const orderedNewTerms = orderNewTerms(
    newTerms,
    settings.newTermOrder,
    input.seed,
  );

  const queue: QueueItem[] = selectedReviews.map((term) => ({
    kind: "review",
    termId: term.termId,
    vector: term.vector,
    level: term.level,
  }));

  for (let i = 0; i < newCount; i++) {
    const term = orderedNewTerms[i];
    if (term === undefined) break;
    queue.push({
      kind: "new",
      termId: term.termId,
      vector: term.vector,
      level: 0,
    });
  }

  const mixInMax = Math.max(0, Math.trunc(settings.mixInMax ?? 0));
  const mixInDue = input.mixInDue ?? [];
  const mixInCount =
    slotsForNew > 0
      ? Math.min(
          mixInMax,
          mixInDue.length,
          Math.max(0, quizSize - queue.length),
        )
      : 0;

  for (let i = 0; i < mixInCount; i++) {
    const term = mixInDue[i];
    if (term === undefined) break;
    queue.push({
      kind: "review",
      termId: term.termId,
      vector: term.vector,
      level: term.level,
    });
  }

  return queue.slice(0, quizSize);
}
