"use client";

import { Spinner } from "@/components/button";
import { useScriptPreference } from "@/components/script-preference";

export function ScriptToggle() {
  const {
    preferTraditional,
    isLoading,
    isSaving,
    error,
    setPreference,
  } = useScriptPreference();

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-pressed={preferTraditional}
        aria-label={preferTraditional
          ? "Traditional characters selected. Switch to simplified"
          : "Simplified characters selected. Switch to traditional"}
        title={preferTraditional ? "Using traditional · tap for simplified" : "Using simplified · tap for traditional"}
        disabled={isLoading || isSaving}
        onClick={() => void setPreference(!preferTraditional)}
        className="inline-flex min-h-10 items-center gap-1 rounded-full border-2 border-plum bg-cream px-2.5 text-xs font-extrabold text-plum shadow-[2px_2px_0_var(--plum)] transition-transform duration-150 hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSaving ? (
          <Spinner />
        ) : (
          <>
            <span className={preferTraditional ? "font-normal opacity-55" : "border-b-2 border-tangerine"}>简</span>
            <span aria-hidden="true" className="font-normal opacity-45">/</span>
            <span className={preferTraditional ? "border-b-2 border-tangerine" : "font-normal opacity-55"}>繁</span>
          </>
        )}
      </button>
      {error ? (
        <span role="alert" className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-52 rounded-xl border-2 border-danger bg-danger-soft p-3 text-xs font-bold leading-5 text-danger shadow-[3px_3px_0_var(--plum)]">
          {error}
        </span>
      ) : null}
    </span>
  );
}
