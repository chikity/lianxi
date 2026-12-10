import { describe, expect, it } from "vitest";

import {
  isQuestionSnapshot,
  parseQuestionQueue,
  toPublicQuestion,
  type Introduction,
  type QuestionSnapshot,
  type StrokeData,
} from "@/lib/quiz/questions";

function validSnapshot(
  overrides: Partial<QuestionSnapshot> = {},
): QuestionSnapshot {
  return {
    qid: "q-1",
    kind: "review",
    termId: 1,
    termType: "word",
    vector: "meaning",
    inputMode: "mc",
    prompt: "你好",
    options: [{ id: "opt-a", text: "hello" }],
    answered: false,
    correctOptionId: "opt-a",
    ...overrides,
  };
}

function withoutField(field: string): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...validSnapshot() };
  delete copy[field];
  return copy;
}

describe("isQuestionSnapshot", () => {
  it("accepts a valid snapshot", () => {
    expect(isQuestionSnapshot(validSnapshot())).toBe(true);
  });

  it.each(["qid", "vector", "answered"])(
    "rejects a snapshot missing %s",
    (field) => {
      expect(isQuestionSnapshot(withoutField(field))).toBe(false);
    },
  );

  it("rejects non-objects and malformed enum fields", () => {
    expect(isQuestionSnapshot(null)).toBe(false);
    expect(isQuestionSnapshot("snapshot")).toBe(false);
    expect(isQuestionSnapshot(validSnapshot({ kind: "cram" as never }))).toBe(false);
    expect(isQuestionSnapshot(validSnapshot({ inputMode: "tap" as never }))).toBe(false);
  });
});

describe("parseQuestionQueue", () => {
  it("accepts an array of valid snapshots", () => {
    const first = validSnapshot();
    const second = validSnapshot({ qid: "q-2", termId: 2 });

    expect(parseQuestionQueue([first, second])).toEqual([first, second]);
  });

  it("returns an empty array for non-array values", () => {
    expect(parseQuestionQueue(null)).toEqual([]);
    expect(parseQuestionQueue(undefined)).toEqual([]);
    expect(parseQuestionQueue({})).toEqual([]);
    expect(parseQuestionQueue("[]")).toEqual([]);
    expect(parseQuestionQueue(42)).toEqual([]);
  });

  it("filters malformed entries out of a mixed array", () => {
    const valid = validSnapshot();

    expect(
      parseQuestionQueue([valid, { qid: "broken" }, null, "nope"]),
    ).toEqual([valid]);
  });
});

describe("toPublicQuestion", () => {
  const introduction: Introduction = {
    simplified: "你好",
    traditional: "你好",
    pinyinMarked: "nǐ hǎo",
    tones: [3, 3],
    definitions: ["hello"],
    exampleSentences: [],
  };
  const strokeData: StrokeData = {
    char: "你",
    strokes: ["M 0 0 L 1 1"],
    medians: [[[0, 0], [1, 1]]],
  };

  it("never includes correctOptionId", () => {
    const snapshot = validSnapshot({
      kind: "new",
      introduction,
      strokeData,
    });
    const publicQuestion = toPublicQuestion(snapshot);

    expect(Object.prototype.hasOwnProperty.call(publicQuestion, "correctOptionId")).toBe(false);
    expect("correctOptionId" in publicQuestion).toBe(false);
    expect(JSON.stringify(publicQuestion)).not.toContain("correctOptionId");
    expect(snapshot.correctOptionId).toBe("opt-a");
  });

  it("passes kind, introduction, and strokeData through unchanged", () => {
    const snapshot = validSnapshot({
      kind: "new",
      introduction,
      strokeData,
    });
    const publicQuestion = toPublicQuestion(snapshot);

    expect(publicQuestion.kind).toBe("new");
    expect(publicQuestion.introduction).toBe(introduction);
    expect(publicQuestion.strokeData).toBe(strokeData);
    expect(publicQuestion.options).toEqual(snapshot.options);
  });
});
