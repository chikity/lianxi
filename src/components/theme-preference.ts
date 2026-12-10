"use client";

import { useCallback, useEffect, useState } from "react";

import { friendlyError, getJson, postJson } from "@/components/api";
import type {
  OkResponse,
  StatsResponse,
  ThemeMode,
} from "@/components/api-types";

export const THEME_COOKIE = "lianxi_theme";

function readCookie(): ThemeMode {
  if (typeof document === "undefined") return "system";
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${THEME_COOKIE}=([^;]+)`),
  );
  const value = match?.[1] ? decodeURIComponent(match[1]) : "system";
  return value === "light" || value === "dark" || value === "system"
    ? value
    : "system";
}

function writeCookie(theme: ThemeMode) {
  if (typeof document === "undefined") return;
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
}

export function applyTheme(theme: ThemeMode) {
  if (typeof document === "undefined") return;
  const dark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}

export function useThemePreference() {
  const [theme, setThemeState] = useState<ThemeMode>(() => readCookie());
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    void getJson<StatsResponse>("/api/stats")
      .then((stats) => {
        if (!active) return;
        setThemeState(stats.theme);
        writeCookie(stats.theme);
        applyTheme(stats.theme);
      })
      .catch(() => {
        // Offline/login: the pre-paint cookie remains the source of truth.
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => {
      if (theme === "system") applyTheme("system");
    };
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [theme]);

  const setTheme = useCallback(async (next: ThemeMode) => {
    setThemeState(next);
    setError(null);
    writeCookie(next);
    applyTheme(next);
    setIsSaving(true);

    try {
      const result = await postJson<OkResponse>("/api/settings", {
        theme: next,
      });
      if (!result.ok) throw new Error("The theme didn’t save. Please try again.");
    } catch (caughtError) {
      setError(friendlyError(caughtError));
    } finally {
      setIsSaving(false);
    }
  }, []);

  return { theme, isSaving, error, setTheme };
}
