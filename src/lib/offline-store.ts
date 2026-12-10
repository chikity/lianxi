import type { Question } from "@/components/api-types";

/**
 * Offline study store (framework-free).
 *
 * - `sessions`: one full server snapshot per schedule (includes correctOptionId;
 *   it never leaves this device).
 * - `outbox`: answer/finish events waiting to be replayed by
 *   POST /api/quiz/sync.
 * - `meta`: the schedule list + snapshot timestamps.
 *
 * Simplifications (documented by design):
 * - MC-only offline grading. Typed/write questions never ship by default; the
 *   prefetch drops non-MC questions.
 * - Local level transitions are display-only (nextMastery). Due dates are NOT
 *   recomputed here — the server's histogram is the source of truth on sync.
 * - XP and dailies are not computed offline; the server awards them when the
 *   outbox replays.
 */

export type OfflineStoreName = "sessions" | "outbox" | "meta";

/** Client-set count of pending outbox events; read by GET /api/quiz/sync-status. */
export const PENDING_COOKIE = "lianxi_pending";

export interface OfflineBackend {
  get<T>(store: OfflineStoreName, key: string): Promise<T | undefined>;
  set<T>(store: OfflineStoreName, key: string, value: T): Promise<void>;
  delete(store: OfflineStoreName, key: string): Promise<void>;
  getAll<T>(store: OfflineStoreName): Promise<{ key: string; value: T }[]>;
  clear(store: OfflineStoreName): Promise<void>;
}

export type OfflineQuestion = Question & {
  termId: number;
  termType: "word" | "hanzi" | "sentence";
  vector: string;
  answered: boolean;
  done: boolean;
  correctOptionId?: string;
  masteryLevel?: number | null;
};

export type OfflineSession = {
  scheduleId: number;
  scheduleName: string;
  sessionId: number;
  total: number;
  questions: OfflineQuestion[];
  savedAt: string;
};

export type OfflineScheduleMeta = {
  id: number;
  name: string;
  termType: "word" | "hanzi" | "sentence";
  frozen: boolean;
};

export type OfflineOutboxEvent =
  | {
      type: "answer";
      sessionId: number;
      qid: string;
      answer: string;
      answeredAt: string;
    }
  | {
      type: "finish";
      sessionId: number;
      finishedAt: string;
    };

export type OfflineSnapshotPayload = {
  sessionId: number;
  scheduleId: number;
  scheduleName: string;
  total: number;
  doneCount: number;
  questions: (Omit<OfflineQuestion, "done"> & { done?: boolean })[];
};

const DB_NAME = "lianxi-offline";
const DB_VERSION = 2;
const STORES: OfflineStoreName[] = ["sessions", "outbox", "meta"];

export function sessionKey(scheduleId: number): string {
  return `schedule:${scheduleId}`;
}

/** Strip device-only grading/level metadata before rendering a question. */
export function toPublicOfflineQuestion(question: OfflineQuestion): Question {
  const {
    correctOptionId: _correctOptionId,
    masteryLevel: _masteryLevel,
    termId: _termId,
    termType: _termType,
    answered: _answered,
    done: _done,
    ...publicQuestion
  } = question;
  return publicQuestion;
}

export function remainingOfflineQuestions(
  session: OfflineSession,
): OfflineQuestion[] {
  return session.questions.filter(
    (question) => !question.done && question.inputMode === "mc",
  );
}

export function markOfflineQuestion(
  session: OfflineSession,
  qid: string,
  patch: Partial<Pick<OfflineQuestion, "answered" | "done" | "masteryLevel">>,
): OfflineSession {
  return {
    ...session,
    questions: session.questions.map((question) =>
      question.qid === qid ? { ...question, ...patch } : question,
    ),
    savedAt: new Date().toISOString(),
  };
}

export function normalizeSnapshot(payload: OfflineSnapshotPayload): OfflineSession {
  const questions = payload.questions
    .filter((question) => question.inputMode === "mc")
    .map((question) => ({
      ...question,
      done: question.done === true,
    }));

  return {
    scheduleId: payload.scheduleId,
    scheduleName: payload.scheduleName,
    sessionId: payload.sessionId,
    total: payload.total,
    questions,
    savedAt: new Date().toISOString(),
  };
}

export function createOfflineStore(backend: OfflineBackend) {
  return {
    async saveSchedules(schedules: OfflineScheduleMeta[]): Promise<void> {
      await backend.set("meta", "schedules", schedules);
      await backend.set("meta", "savedAt", new Date().toISOString());
    },

    async loadSchedules(): Promise<OfflineScheduleMeta[]> {
      return (await backend.get<OfflineScheduleMeta[]>("meta", "schedules")) ?? [];
    },

    async saveSession(session: OfflineSession): Promise<void> {
      await backend.set("sessions", sessionKey(session.scheduleId), session);
    },

    async loadSession(scheduleId: number): Promise<OfflineSession | undefined> {
      return backend.get<OfflineSession>("sessions", sessionKey(scheduleId));
    },

    async deleteSession(scheduleId: number): Promise<void> {
      await backend.delete("sessions", sessionKey(scheduleId));
    },

    async listSessions(): Promise<OfflineSession[]> {
      const rows = await backend.getAll<OfflineSession>("sessions");
      return rows.map((row) => row.value);
    },

    async getOutbox(): Promise<OfflineOutboxEvent[]> {
      return (await backend.get<OfflineOutboxEvent[]>("outbox", "events")) ?? [];
    },

    async appendOutbox(event: OfflineOutboxEvent): Promise<number> {
      const events = await this.getOutbox();
      const next = [...events, event];
      await backend.set("outbox", "events", next);
      return next.length;
    },

    async clearOutbox(): Promise<void> {
      await backend.set("outbox", "events", []);
    },

    async clearAll(): Promise<void> {
      await Promise.all(STORES.map((store) => backend.clear(store)));
    },
  };
}

export type OfflineStore = ReturnType<typeof createOfflineStore>;

class IndexedDbBackend implements OfflineBackend {
  private database: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    if (this.database) return this.database;

    this.database = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const database = request.result;
        for (const store of STORES) {
          if (!database.objectStoreNames.contains(store)) {
            database.createObjectStore(store);
          }
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    return this.database;
  }

  async get<T>(store: OfflineStoreName, key: string): Promise<T | undefined> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const request = database
        .transaction(store, "readonly")
        .objectStore(store)
        .get(key);
      request.onsuccess = () => resolve(request.result as T | undefined);
      request.onerror = () => reject(request.error);
    });
  }

  async set<T>(
    store: OfflineStoreName,
    key: string,
    value: T,
  ): Promise<void> {
    const database = await this.open();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(store, "readwrite");
      transaction.objectStore(store).put(value, key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  async delete(store: OfflineStoreName, key: string): Promise<void> {
    const database = await this.open();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(store, "readwrite");
      transaction.objectStore(store).delete(key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  async getAll<T>(
    store: OfflineStoreName,
  ): Promise<{ key: string; value: T }[]> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const rows: { key: string; value: T }[] = [];
      const request = database
        .transaction(store, "readonly")
        .objectStore(store)
        .openCursor();

      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve(rows);
          return;
        }
        rows.push({ key: String(cursor.key), value: cursor.value as T });
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
  }

  async clear(store: OfflineStoreName): Promise<void> {
    const database = await this.open();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(store, "readwrite");
      transaction.objectStore(store).clear();
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }
}

let singleton: OfflineStore | null = null;

/** Browser-only singleton; returns null during SSR or when IDB is unavailable. */
export function getOfflineStore(): OfflineStore | null {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return null;
  }
  singleton ??= createOfflineStore(new IndexedDbBackend());
  return singleton;
}
