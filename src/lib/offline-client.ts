import type { Schedule } from "@/components/api-types";

import {
  PENDING_COOKIE,
  getOfflineStore,
  normalizeSnapshot,
  type OfflineOutboxEvent,
  type OfflineSession,
  type OfflineSnapshotPayload,
} from "@/lib/offline-store";

let syncing = false;

function setPendingCookie(count: number) {
  if (typeof document === "undefined") return;
  document.cookie = `${PENDING_COOKIE}=${count}; path=/; max-age=604800; samesite=lax`;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    throw new Error(`offline prefetch failed: ${response.status}`);
  }
  return (await response.json()) as T;
}

/**
 * Best-effort dashboard prefetch: adopt-or-start one active session per
 * non-frozen schedule, then download its full snapshot (including the
 * device-local correctOptionId) into IndexedDB. Never throws.
 */
export async function prefetchOfflineSnapshots(
  schedules: Schedule[],
): Promise<void> {
  if (typeof window === "undefined" || navigator.onLine === false) return;
  const store = getOfflineStore();
  if (!store) return;

  try {
    await store.saveSchedules(
      schedules.map((schedule) => ({
        id: schedule.id,
        name: schedule.name,
        termType: schedule.termType,
        frozen: schedule.frozen,
      })),
    );
  } catch {
    return;
  }

  for (const schedule of schedules) {
    if (schedule.frozen) continue;

    try {
      let sessionId: number | null = null;

      const active = await fetchJson<{
        active: boolean;
        sessionId?: number;
        questions?: unknown[];
      }>(`/api/quiz/active?scheduleId=${schedule.id}`);

      if (active.active && typeof active.sessionId === "number") {
        if ((active.questions?.length ?? 0) > 0) {
          sessionId = active.sessionId;
        } else {
          await fetchJson("/api/quiz/finish", {
            method: "POST",
            body: JSON.stringify({ sessionId: active.sessionId }),
          });
        }
      }

      if (sessionId === null) {
        const started = await fetchJson<{
          sessionId: number;
          questions: unknown[];
        }>("/api/quiz/start", {
          method: "POST",
          body: JSON.stringify({ scheduleId: schedule.id }),
        });
        if (started.questions.length === 0) {
          await fetchJson("/api/quiz/finish", {
            method: "POST",
            body: JSON.stringify({ sessionId: started.sessionId }),
          });
          continue;
        }
        sessionId = started.sessionId;
      }

      const snapshot = await fetchJson<OfflineSnapshotPayload>(
        `/api/quiz/offline-snapshot?sessionId=${sessionId}`,
      );
      await store.saveSession(normalizeSnapshot(snapshot));
    } catch {
      // Best effort: a schedule without a snapshot simply stays online-only.
    }
  }
}

export async function loadOfflineSession(
  scheduleId: number,
): Promise<OfflineSession | undefined> {
  const store = getOfflineStore();
  if (!store) return undefined;

  try {
    const [session, outbox] = await Promise.all([
      store.loadSession(scheduleId),
      store.getOutbox(),
    ]);
    setPendingCookie(outbox.length);
    return session;
  } catch {
    return undefined;
  }
}

export async function saveOfflineSession(session: OfflineSession): Promise<void> {
  const store = getOfflineStore();
  if (!store) return;
  try {
    await store.saveSession(session);
  } catch {
    // Local persistence is best effort.
  }
}

export async function deleteOfflineSession(scheduleId: number): Promise<void> {
  const store = getOfflineStore();
  if (!store) return;
  try {
    await store.deleteSession(scheduleId);
  } catch {
    // Best effort.
  }
}

export async function appendOfflineEvent(
  event: OfflineOutboxEvent,
): Promise<void> {
  const store = getOfflineStore();
  if (!store) return;
  try {
    const count = await store.appendOutbox(event);
    setPendingCookie(count);
  } catch {
    // Best effort.
  }
}

/** Replay pending events through POST /api/quiz/sync; clears them on success. */
export async function syncOfflineOutbox(): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    navigator.onLine === false ||
    syncing
  ) {
    return false;
  }

  const store = getOfflineStore();
  if (!store) return false;

  syncing = true;
  try {
    const events = await store.getOutbox();
    setPendingCookie(events.length);
    if (events.length === 0) return true;

    const response = await fetch("/api/quiz/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ events }),
    });
    if (!response.ok) return false;

    await store.clearOutbox();
    setPendingCookie(0);
    return true;
  } catch {
    return false;
  } finally {
    syncing = false;
  }
}
