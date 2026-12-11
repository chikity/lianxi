"use client";

import type { SearchResult } from "@/components/api-types";
import { tonesFromMarkedPinyin } from "@/components/pinyin-utils";
import { useScriptPreference } from "@/components/script-preference";
import { TonePinyin } from "@/components/study/tone-pinyin";
import type { TermReference } from "@/components/term-sheet/types";

interface SearchResultsProps {
  results: SearchResult[];
  onSelect: (term: TermReference) => void;
}

export function SearchResults({ results, onSelect }: SearchResultsProps) {
  const { preferTraditional } = useScriptPreference();

  return (
    <ol className="grid gap-4">
      {results.map((result) => {
        const isWord = "simplified" in result;
        const simplified = isWord ? result.simplified : result.char;
        const traditional = result.traditional;
        const primary = preferTraditional ? traditional : simplified;
        const secondary = preferTraditional ? simplified : traditional;
        const meanings = isWord ? result.definitions : result.meanings;
        const termType = isWord ? "word" : "hanzi";

        return (
          <li key={`${termType}-${result.id}`}>
            <button
              type="button"
              onClick={() => onSelect({ type: termType, id: result.id })}
              className="group w-full rounded-[14px_19px_13px_17px] border-2 border-plum bg-cream p-4 text-left shadow-[3px_4px_0_var(--plum)] transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-[4px_5px_0_var(--tangerine)] active:translate-y-0.5 active:shadow-[2px_2px_0_var(--plum)] sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[9px] font-extrabold uppercase tracking-wide text-plum-soft">
                    {isWord ? "Word" : "Character"}
                  </span>
                  <span
                    lang={preferTraditional ? "zh-Hant" : "zh-CN"}
                    className="mt-1 block break-words font-hanzi text-4xl font-medium leading-tight text-plum"
                  >
                    {primary}
                  </span>
                  {secondary !== primary ? (
                    <span lang={preferTraditional ? "zh-CN" : "zh-Hant"} className="mt-1 block font-hanzi text-lg text-plum-soft">
                      {secondary}
                    </span>
                  ) : null}
                </div>

                {result.mastery !== null ? (
                  <span className="shrink-0 rotate-2 rounded-[6px_8px_5px_7px] border border-plum bg-butter-light px-2 py-1 text-[10px] font-extrabold text-plum shadow-[1px_2px_0_var(--plum)]">
                    Lv {result.mastery} · {result.mastery >= 6 ? "known" : "learning"}
                  </span>
                ) : null}
              </div>

              <span className="mt-3 block font-display text-xl leading-7">
                <TonePinyin
                  pinyinMarked={result.pinyinMarked}
                  tones={tonesFromMarkedPinyin(result.pinyinMarked)}
                />
              </span>
              <span className="mt-2 block text-sm font-semibold leading-6 text-plum-soft">
                {meanings.slice(0, 2).join(" · ")}
              </span>
              <span className="mt-3 flex items-center justify-between gap-3 border-t-[1.5px] border-dashed border-plum/25 pt-2 text-[10px] font-extrabold text-plum-soft">
                <span>{isWord ? "Word details" : `${result.strokeCount} strokes`}</span>
                <span aria-hidden="true" className="font-display text-lg text-tangerine transition-transform group-hover:translate-x-1">→</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
