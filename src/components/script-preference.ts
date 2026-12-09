"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { friendlyError, getJson, postJson } from "@/components/api";
import type { OkResponse, StatsResponse } from "@/components/api-types";

interface ScriptPreferenceState {
  preferTraditional: boolean;
  isLoading: boolean;
  isSaving: boolean;
  error: string | null;
}

const serverSnapshot: ScriptPreferenceState = {
  preferTraditional: false,
  isLoading: true,
  isSaving: false,
  error: null,
};

let snapshot = serverSnapshot;
let loaded = false;
let loadPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function update(patch: Partial<ScriptPreferenceState>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): ScriptPreferenceState {
  return snapshot;
}

function getServerSnapshot(): ScriptPreferenceState {
  return serverSnapshot;
}

function ensurePreferenceLoaded(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (loadPromise) return loadPromise;

  update({ isLoading: true, error: null });
  loadPromise = getJson<StatsResponse>("/api/stats")
    .then((stats) => {
      loaded = true;
      update({
        preferTraditional: stats.preferTraditional,
        isLoading: false,
        error: null,
      });
    })
    .catch((caughtError: unknown) => {
      update({ isLoading: false, error: friendlyError(caughtError) });
    })
    .finally(() => {
      loadPromise = null;
    });

  return loadPromise;
}

export function useScriptPreference() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    void ensurePreferenceLoaded();
  }, []);

  const setPreference = useCallback(async (preferTraditional: boolean) => {
    if (snapshot.isSaving) return;

    const previous = snapshot.preferTraditional;
    loaded = true;
    update({ preferTraditional, isSaving: true, error: null });

    try {
      const result = await postJson<OkResponse>("/api/settings", {
        preferTraditional,
      });

      if (!result.ok) {
        throw new Error("The script setting didn’t save. Please try again.");
      }
    } catch (caughtError) {
      update({
        preferTraditional: previous,
        error: friendlyError(caughtError),
      });
    } finally {
      update({ isSaving: false });
    }
  }, []);

  return { ...state, setPreference };
}
