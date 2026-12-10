import { describe, expect, it } from "vitest";

import {
  createOfflineStore,
  markOfflineQuestion,
  normalizeSnapshot,
  remainingOfflineQuestions,
  toPublicOfflineQuestion,
  type OfflineBackend,
  type OfflineQuestion,
  type OfflineSession,
  type OfflineSnapshotPayload,
  type OfflineStoreName,
} from "./offline-store";

class MemoryBackend implements OfflineBackend {
  private data = new Map<OfflineStoreName, Map<string, unknown>>([
    ["sessions", new Map()],
    ["outbox", new Map()],
    ["meta", new Map()],
  ]);

  async get<T>(store: OfflineStoreName, key: string): Promise<T | undefined> {
    return this.data.get(store)?.get(key) as T | undefined;
  }

  async set<T>(store: OfflineStoreName, key: string, value: T): Promise<void> {
    this.data.get(store)?.set(key, value);
  }

  async delete(store: OfflineStoreName, key: string): Promise<void> {
    this.data.get(store)?.delete(key);
  }

  async getAll<T>(
    store: OfflineStoreName,
  ): Promise<{ key: string; value: T }[]> {
    return [...(this.data.get(store) ?? new Map())].map(([key, value]) => ({
      key,
      value: value as T,
    }));
  }

  async clear(store: OfflineStoreName): Promise<void> {
    this.data.get(store)?.clear();
  }
}

function question(
  qid: string,
  inputMode: "mc" | "pinyin" = "mc",
): OfflineQuestion {
  return {
    qid,
    kind: "new",
    vector: "hanzi→pinyin",
    prompt: "中国",
    inputMode,
    options: [
      { id: "a", text: "zhōngguó" },
      { id: "b", text: "zhōng" },
    ],
    answered: false,
    done: false,
    correctOptionId: "a",
    termId: 1,
    termType: "word",
    masteryLevel: 0,
  };
}

function snapshot(): OfflineSnapshotPayload {
  return {
    sessionId: 10,
    scheduleId: 1,
    scheduleName: "Words · HSK 1–3",
    total: 2,
    doneCount: 0,
    questions: [question("q1"), question("q2", "pinyin")],
  };
}

describe("offline store", () => {
  it("normalizes snapshots to MC-only questions and keeps the server total", () => {
    const session = normalizeSnapshot(snapshot());

    expect(session.total).toBe(2);
    expect(session.questions.map((item) => item.qid)).toEqual(["q1"]);
    expect(session.questions[0]?.done).toBe(false);
    expect(remainingOfflineQuestions(session)).toHaveLength(1);
  });

  it("marks answers done locally and strips grading data for render", () => {
    const session = normalizeSnapshot(snapshot());
    const updated = markOfflineQuestion(session, "q1", {
      answered: true,
      done: true,
      masteryLevel: 1,
    });

    expect(updated.questions[0]).toMatchObject({
      answered: true,
      done: true,
      masteryLevel: 1,
    });
    expect(remainingOfflineQuestions(updated)).toHaveLength(0);

    const publicQuestion = toPublicOfflineQuestion(updated.questions[0]!);
    expect(publicQuestion).not.toHaveProperty("correctOptionId");
    expect(publicQuestion).not.toHaveProperty("masteryLevel");
    expect(publicQuestion.qid).toBe("q1");
  });

  it("persists sessions, schedules, and the outbox", async () => {
    const store = createOfflineStore(new MemoryBackend());
    const session = normalizeSnapshot(snapshot());

    await store.saveSession(session);
    await store.saveSchedules([
      { id: 1, name: "Words · HSK 1–3", termType: "word", frozen: false },
    ]);
    await store.appendOutbox({
      type: "answer",
      sessionId: 10,
      qid: "q1",
      answer: "a",
      answeredAt: "2026-12-10T00:00:00.000Z",
    });
    await store.appendOutbox({
      type: "finish",
      sessionId: 10,
      finishedAt: "2026-12-10T00:01:00.000Z",
    });

    expect((await store.loadSession(1))?.sessionId).toBe(10);
    expect(await store.loadSchedules()).toHaveLength(1);
    expect(await store.getOutbox()).toHaveLength(2);

    await store.clearOutbox();
    expect(await store.getOutbox()).toHaveLength(0);
  });

  it("round-trips a session key by schedule id", async () => {
    const store = createOfflineStore(new MemoryBackend());
    const session: OfflineSession = {
      ...normalizeSnapshot(snapshot()),
      scheduleId: 42,
    };

    await store.saveSession(session);
    expect((await store.loadSession(42))?.scheduleId).toBe(42);
    await store.deleteSession(42);
    expect(await store.loadSession(42)).toBeUndefined();
  });
});
