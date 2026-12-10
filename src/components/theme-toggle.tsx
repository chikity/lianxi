"use client";

import { Spinner } from "@/components/button";
import { useThemePreference } from "@/components/theme-preference";
import type { ThemeMode } from "@/components/api-types";

const options: { mode: ThemeMode; icon: string; label: string }[] = [
  { mode: "light", icon: "☀", label: "Light theme" },
  { mode: "system", icon: "◐", label: "System theme" },
  { mode: "dark", icon: "☾", label: "Dark theme" },
];

export function ThemeToggle() {
  const { theme, isSaving, error, setTheme } = useThemePreference();

  return (
    <span className="relative inline-flex">
      <span
        role="group"
        aria-label="Theme"
        className="inline-flex items-center gap-0.5 rounded-full border-2 border-plum bg-cream p-0.5 shadow-[2px_2px_0_var(--plum)]"
      >
        {options.map((option) => {
          const active = theme === option.mode;
          return (
            <button
              key={option.mode}
              type="button"
              aria-pressed={active}
              aria-label={option.label}
              title={option.label}
              disabled={isSaving}
              onClick={() => void setTheme(option.mode)}
              className={`inline-flex min-h-8 min-w-8 items-center justify-center rounded-full px-1.5 text-sm transition-colors disabled:cursor-wait disabled:opacity-60 ${
                active
                  ? "border-b-2 border-tangerine font-extrabold text-plum"
                  : "font-normal text-plum-soft hover:bg-cream-light"
              }`}
            >
              <span aria-hidden="true">{option.icon}</span>
            </button>
          );
        })}
        {isSaving ? <Spinner className="mx-0.5 size-3" /> : null}
      </span>
      {error ? (
        <span
          role="alert"
          className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-52 rounded-xl border-2 border-danger bg-danger-soft p-3 text-xs font-bold leading-5 text-danger shadow-[3px_3px_0_var(--plum)]"
        >
          {error}
        </span>
      ) : null}
    </span>
  );
}
