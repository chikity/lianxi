import { describe, expect, it } from "vitest";
import type {
  DueTerm,
  NewTerm,
  QueueSettings,
} from "./queue";
import { buildQueue } from "./queue";

function dueTerm(termId: number, level: number, day: number): DueTerm {
  return {
    termId,
    vector: "meaning",
    level,
    dueAt: new Date(Date.UTC(2026, 0, day)),
  };
}

function newTerm(termId: number): NewTerm {
  return { termId, vector: "meaning" };
}

function settings(overrides: Partial<QueueSettings> = {}): QueueSettings {
  return {
    quizSize: 5,
    newPerQuiz: 5,
    maxNewPerDay: 10,
    pace: "normal",
    reviewsFirst: true,
    ...overrides,
  };
}

describe("buildQueue", () => {
  it("sorts reviews by level ascending, then dueAt ascending", () => {
    const queue = buildQueue({
      due: [
        dueTerm(101, 3, 1),
        dueTerm(102, 1, 5),
        dueTerm(103, 1, 2),
        dueTerm(104, 2, 1),
      ],
      newTerms: [],
      settings: settings({ quizSize: 10 }),
      newIntroducedToday: 0,
    });

    expect(queue.map((item) => item.termId)).toEqual([103, 102, 104, 101]);
    expect(queue.every((item) => item.kind === "review")).toBe(true);
  });

  it("puts reviews before new terms when there is room", () => {
    const queue = buildQueue({
      due: [dueTerm(201, 2, 3)],
      newTerms: [newTerm(301), newTerm(302), newTerm(303)],
      settings: settings({ quizSize: 5 }),
      newIntroducedToday: 0,
    });

    expect(queue.map((item) => item.termId)).toEqual([201, 301, 302, 303]);
    expect(queue[0]?.kind).toBe("review");
    expect(queue.slice(1).every((item) => item.kind === "new")).toBe(true);
  });

  it("gives every slot to reviews when reviewsFirst and due >= quizSize", () => {
    const queue = buildQueue({
      due: [dueTerm(1, 1, 1), dueTerm(2, 2, 2), dueTerm(3, 3, 3)],
      newTerms: [newTerm(10), newTerm(11)],
      settings: settings({ quizSize: 2, reviewsFirst: true }),
      newIntroducedToday: 0,
    });

    expect(queue).toHaveLength(2);
    expect(queue.map((item) => item.termId)).toEqual([1, 2]);
    expect(queue.every((item) => item.kind === "review")).toBe(true);
  });

  it("still fills the queue with reviews when reviewsFirst is false and due >= quizSize", () => {
    const queue = buildQueue({
      due: [dueTerm(1, 1, 1), dueTerm(2, 2, 2), dueTerm(3, 3, 3)],
      newTerms: [newTerm(10)],
      settings: settings({ quizSize: 2, reviewsFirst: false }),
      newIntroducedToday: 0,
    });

    expect(queue.map((item) => item.termId)).toEqual([1, 2]);
    expect(queue.every((item) => item.kind === "review")).toBe(true);
  });

  it("fills remaining slots with new terms when reviewsFirst is true and reviews are short", () => {
    const queue = buildQueue({
      due: [dueTerm(1, 1, 1)],
      newTerms: [newTerm(10), newTerm(11), newTerm(12), newTerm(13)],
      settings: settings({ quizSize: 4, newPerQuiz: 3, reviewsFirst: true }),
      newIntroducedToday: 0,
    });

    expect(queue.map((item) => item.termId)).toEqual([1, 10, 11, 12]);
    expect(queue).toHaveLength(4);
  });

  it("fills remaining slots the same way when reviewsFirst is false and reviews are short", () => {
    const queue = buildQueue({
      due: [dueTerm(1, 1, 1)],
      newTerms: [newTerm(10), newTerm(11), newTerm(12), newTerm(13)],
      settings: settings({ quizSize: 4, newPerQuiz: 3, reviewsFirst: false }),
      newIntroducedToday: 0,
    });

    expect(queue.map((item) => item.termId)).toEqual([1, 10, 11, 12]);
  });

  it("caps new terms per quiz with newPerQuiz", () => {
    const queue = buildQueue({
      due: [],
      newTerms: [newTerm(10), newTerm(11), newTerm(12), newTerm(13)],
      settings: settings({ quizSize: 10, newPerQuiz: 2 }),
      newIntroducedToday: 0,
    });

    expect(queue.map((item) => item.termId)).toEqual([10, 11]);
  });

  it("caps new terms per day with maxNewPerDay minus what was already introduced", () => {
    const queue = buildQueue({
      due: [],
      newTerms: [newTerm(10), newTerm(11), newTerm(12), newTerm(13)],
      settings: settings({ quizSize: 10, newPerQuiz: 10, maxNewPerDay: 5 }),
      newIntroducedToday: 3,
    });

    expect(queue.map((item) => item.termId)).toEqual([10, 11]);
  });

  it("introduces no new terms once the daily cap is reached", () => {
    const queue = buildQueue({
      due: [],
      newTerms: [newTerm(10)],
      settings: settings({ quizSize: 5, maxNewPerDay: 5 }),
      newIntroducedToday: 5,
    });

    expect(queue).toEqual([]);
  });

  it("treats a daily cap of zero as no new terms", () => {
    const queue = buildQueue({
      due: [dueTerm(1, 2, 1)],
      newTerms: [newTerm(10)],
      settings: settings({ quizSize: 5, maxNewPerDay: 0 }),
      newIntroducedToday: 0,
    });

    expect(queue.map((item) => item.termId)).toEqual([1]);
  });

  it("never introduces new terms in review_only pace", () => {
    const withReviews = buildQueue({
      due: [dueTerm(1, 1, 1)],
      newTerms: [newTerm(10), newTerm(11)],
      settings: settings({ quizSize: 5, pace: "review_only" }),
      newIntroducedToday: 0,
    });
    expect(withReviews.map((item) => item.termId)).toEqual([1]);

    const withoutReviews = buildQueue({
      due: [],
      newTerms: [newTerm(10)],
      settings: settings({ quizSize: 5, pace: "review_only" }),
      newIntroducedToday: 0,
    });
    expect(withoutReviews).toEqual([]);
  });

  it("caps the total queue at quizSize", () => {
    const queue = buildQueue({
      due: [dueTerm(1, 1, 1), dueTerm(2, 2, 2)],
      newTerms: [newTerm(10), newTerm(11), newTerm(12)],
      settings: settings({
        quizSize: 3,
        newPerQuiz: 5,
        maxNewPerDay: 10,
      }),
      newIntroducedToday: 0,
    });

    expect(queue).toHaveLength(3);
    expect(queue.map((item) => item.termId)).toEqual([1, 2, 10]);
  });

  it("takes new terms in the order supplied", () => {
    const queue = buildQueue({
      due: [],
      newTerms: [newTerm(901), newTerm(902), newTerm(903)],
      settings: settings({ quizSize: 2, newPerQuiz: 5 }),
      newIntroducedToday: 0,
    });

    expect(queue.map((item) => item.termId)).toEqual([901, 902]);
  });

  it("assigns level 0 to new terms", () => {
    const queue = buildQueue({
      due: [],
      newTerms: [newTerm(10)],
      settings: settings({ quizSize: 1 }),
      newIntroducedToday: 0,
    });

    expect(queue).toEqual([
      { kind: "new", termId: 10, vector: "meaning", level: 0 },
    ]);
  });

  it("honors the smaller of newPerQuiz and the daily remainder", () => {
    const queue = buildQueue({
      due: [],
      newTerms: [newTerm(10), newTerm(11), newTerm(12), newTerm(13)],
      settings: settings({ quizSize: 10, newPerQuiz: 4, maxNewPerDay: 10 }),
      newIntroducedToday: 8,
    });

    // Daily remainder is 2, which is smaller than newPerQuiz 4.
    expect(queue.map((item) => item.termId)).toEqual([10, 11]);
  });

  it("reverses the supplied new-term list before applying the cap", () => {
    const queue = buildQueue({
      due: [],
      newTerms: [newTerm(10), newTerm(11), newTerm(12), newTerm(13)],
      settings: settings({
        quizSize: 10,
        newPerQuiz: 2,
        newTermOrder: "reverse",
      }),
      newIntroducedToday: 0,
    });

    // Reverse selects from the newest end, then the cap applies.
    expect(queue.map((item) => item.termId)).toEqual([13, 12]);
  });

  it("keeps deterministic random new-term order for the same seed", () => {
    const newTerms = [10, 11, 12, 13, 14, 15].map(newTerm);
    const base = {
      due: [],
      newTerms,
      settings: settings({
        quizSize: 6,
        newPerQuiz: 6,
        newTermOrder: "random" as const,
      }),
      newIntroducedToday: 0,
    };

    const first = buildQueue({ ...base, seed: 42 });
    const second = buildQueue({ ...base, seed: 42 });
    const otherSeed = buildQueue({ ...base, seed: 7 });

    expect(first).toEqual(second);
    expect(first.map((item) => item.termId).sort((a, b) => a - b)).toEqual([
      10, 11, 12, 13, 14, 15,
    ]);
    expect(first.map((item) => item.termId)).not.toEqual(
      otherSeed.map((item) => item.termId),
    );
  });

  it("uses identity new-term order for random without a seed", () => {
    const queue = buildQueue({
      due: [],
      newTerms: [newTerm(10), newTerm(11), newTerm(12), newTerm(13)],
      settings: settings({
        quizSize: 4,
        newPerQuiz: 4,
        newTermOrder: "random",
      }),
      newIntroducedToday: 0,
    });

    expect(queue.map((item) => item.termId)).toEqual([10, 11, 12, 13]);
  });

  it("appends borrowed reviews after the schedule's own terms", () => {
    const borrowed: DueTerm[] = [
      {
        termId: 90,
        vector: "reading",
        level: 4,
        dueAt: new Date(Date.UTC(2026, 0, 9)),
      },
      {
        termId: 91,
        vector: "meaning",
        level: 1,
        dueAt: new Date(Date.UTC(2026, 0, 8)),
      },
    ];

    const queue = buildQueue({
      due: [dueTerm(1, 2, 3)],
      newTerms: [newTerm(10)],
      settings: settings({ quizSize: 5, mixInMax: 2 }),
      newIntroducedToday: 0,
      mixInDue: borrowed,
    });

    expect(queue.map((item) => item.termId)).toEqual([1, 10, 90, 91]);
    expect(queue.slice(-2)).toEqual([
      { kind: "review", termId: 90, vector: "reading", level: 4 },
      { kind: "review", termId: 91, vector: "meaning", level: 1 },
    ]);
  });

  it("caps borrowed reviews with mixInMax", () => {
    const queue = buildQueue({
      due: [],
      newTerms: [],
      settings: settings({ quizSize: 5, mixInMax: 2 }),
      newIntroducedToday: 0,
      mixInDue: [dueTerm(90, 1, 1), dueTerm(91, 2, 2), dueTerm(92, 3, 3)],
    });

    expect(queue.map((item) => item.termId)).toEqual([90, 91]);
  });

  it("limits mix-in to leftover quiz capacity", () => {
    const queue = buildQueue({
      due: [dueTerm(1, 1, 1)],
      newTerms: [newTerm(10)],
      settings: settings({ quizSize: 3, mixInMax: 5 }),
      newIntroducedToday: 0,
      mixInDue: [dueTerm(90, 1, 1), dueTerm(91, 2, 2), dueTerm(92, 3, 3)],
    });

    // Own terms fill two slots; only one borrowed term fits.
    expect(queue.map((item) => item.termId)).toEqual([1, 10, 90]);
    expect(queue).toHaveLength(3);
  });

  it("never lets mix-in displace the schedule's own terms", () => {
    const queue = buildQueue({
      due: [dueTerm(1, 1, 1), dueTerm(2, 2, 2), dueTerm(3, 3, 3)],
      newTerms: [],
      settings: settings({ quizSize: 3, mixInMax: 3 }),
      newIntroducedToday: 0,
      mixInDue: [dueTerm(90, 1, 1), dueTerm(91, 2, 2)],
    });

    expect(queue.map((item) => item.termId)).toEqual([1, 2, 3]);
    expect(queue.every((item) => item.kind === "review")).toBe(true);
  });

  it("still mixes borrowed reviews in review_only pace", () => {
    const queue = buildQueue({
      due: [dueTerm(1, 1, 1)],
      newTerms: [newTerm(10)],
      settings: settings({
        quizSize: 5,
        pace: "review_only",
        mixInMax: 2,
      }),
      newIntroducedToday: 0,
      mixInDue: [dueTerm(90, 1, 1), dueTerm(91, 2, 2)],
    });

    // No new term (pace), but borrowed reviews fill the remaining capacity.
    expect(queue.map((item) => item.termId)).toEqual([1, 90, 91]);
    expect(queue.some((item) => item.kind === "new")).toBe(false);
  });

  it("ignores new-term caps when borrowing reviews", () => {
    const queue = buildQueue({
      due: [dueTerm(1, 1, 1)],
      newTerms: [newTerm(10)],
      settings: settings({
        quizSize: 5,
        maxNewPerDay: 0,
        mixInMax: 2,
      }),
      newIntroducedToday: 0,
      mixInDue: [dueTerm(90, 1, 1)],
    });

    expect(queue.map((item) => item.termId)).toEqual([1, 90]);
  });

  it("keeps defaults unchanged when the new knobs are omitted", () => {
    const queue = buildQueue({
      due: [dueTerm(1, 1, 1)],
      newTerms: [newTerm(10), newTerm(11)],
      settings: settings({ quizSize: 5 }),
      newIntroducedToday: 0,
      // mixInMax omitted (defaults to 0) and newTermOrder omitted (list).
      mixInDue: [dueTerm(90, 1, 1)],
    });

    expect(queue.map((item) => item.termId)).toEqual([1, 10, 11]);
  });

  it("returns an empty queue for an empty input", () => {
    const queue = buildQueue({
      due: [],
      newTerms: [],
      settings: settings(),
      newIntroducedToday: 0,
    });

    expect(queue).toEqual([]);
  });
});
