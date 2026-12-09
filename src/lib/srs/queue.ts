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

export interface QueueSettings {
  quizSize: number;
  newPerQuiz: number;
  maxNewPerDay: number;
  pace: "relaxed" | "normal" | "review_only";
  reviewsFirst: boolean;
}

export interface QueueItem {
  kind: "review" | "new";
  termId: number;
  vector: string;
  level: number;
}

/**
 * Build one quiz queue.
 *
 * Rules:
 * 1. Reviews are sorted by mastery level ascending, then dueAt ascending.
 * 2. New terms are taken in the order supplied by the caller.
 * 3. newAllowance = min(newPerQuiz, max(0, maxNewPerDay − newIntroducedToday)).
 * 4. pace "review_only" never introduces new terms.
 * 5. If reviewsFirst is true and due.length >= quizSize, every slot goes to
 *    reviews and no new terms are added.
 * 6. Otherwise reviews come first, then new terms fill the remaining slots
 *    until quizSize is reached. New terms are capped by newAllowance.
 * 7. The result is capped at quizSize items.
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

  const queue: QueueItem[] = selectedReviews.map((term) => ({
    kind: "review",
    termId: term.termId,
    vector: term.vector,
    level: term.level,
  }));

  for (let i = 0; i < newCount; i++) {
    const term = newTerms[i];
    if (term === undefined) break;
    queue.push({
      kind: "new",
      termId: term.termId,
      vector: term.vector,
      level: 0,
    });
  }

  return queue.slice(0, quizSize);
}
