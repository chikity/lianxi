"use client";

import { useState } from "react";

import { tonesFromMarkedPinyin } from "@/components/pinyin-utils";
import {
  alignSentenceCharacters,
  type CharacterCell,
} from "@/components/example-sentence";
import { TonePinyin } from "@/components/study/tone-pinyin";

interface BlankRange {
  start: number;
  length: number;
}

interface SentencePromptProps {
  chinese: string;
  pinyinMarked: string;
  charKnown: boolean[];
  blank?: BlankRange;
  className?: string;
}

function BlankSlot({ length }: { length: number }) {
  return (
    <span
      className="relative mx-1 inline-block h-[1.15em] rounded-[3px] border-b-2 border-dashed border-plum/55 bg-butter-light/45 align-baseline"
      style={{ width: `${Math.max(3.25, length * 1.05)}rem` }}
    >
      <span aria-hidden="true" className="absolute -top-1 left-1/2 h-2.5 w-9 -translate-x-1/2 -rotate-3 border-x border-plum/10 bg-cream/85" />
      <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center font-hanzi text-base text-plum/10">练</span>
    </span>
  );
}

export function SentencePrompt({
  chinese,
  pinyinMarked,
  charKnown,
  blank,
  className = "",
}: SentencePromptProps) {
  const characters = Array.from(chinese);
  const blankIsValid =
    blank !== undefined &&
    Number.isInteger(blank.start) &&
    Number.isInteger(blank.length) &&
    blank.start >= 0 &&
    blank.length > 0 &&
    blank.start + blank.length <= characters.length;
  const blankEnd = blankIsValid ? blank.start + blank.length : -1;
  const aligned = alignSentenceCharacters({ chinese, pinyinMarked, charKnown });
  const cells: CharacterCell[] = aligned ?? characters.map((character) => ({
    character,
    syllable: null,
    showPinyin: false,
  }));
  const [revealed, setRevealed] = useState<Set<number>>(new Set());

  function toggleRevealed(index: number) {
    setRevealed((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  const hasRevealable =
    aligned !== null &&
    cells.some(
      (cell) => !cell.showPinyin && cell.syllable !== null,
    );

  const accessibleSentence = characters
    .map((character, index) => {
      if (blankIsValid && index >= blank.start && index < blankEnd) {
        return index === blank.start ? " [missing word] " : "";
      }
      return character;
    })
    .join("");

  return (
    <span className="block">
      <span className="sr-only">{accessibleSentence}</span>
      <span
        aria-hidden={hasRevealable ? undefined : true}
        className={`flex flex-wrap items-start font-hanzi text-[1.65rem] font-medium leading-relaxed text-plum ${className}`}
      >
        {cells.map((cell, index) => {
          if (blankIsValid && index >= blank.start && index < blankEnd) {
            return index === blank.start ? <BlankSlot key="blank" length={blank.length} /> : null;
          }

          const isRevealed = revealed.has(index);
          const showPinyin = cell.showPinyin || isRevealed;
          const canReveal =
            aligned !== null &&
            !cell.showPinyin &&
            cell.syllable !== null &&
            cell.syllable.length > 0;

          return (
            <span key={`${cell.character}-${index}`} className="inline-flex flex-col items-center whitespace-pre">
              {canReveal ? (
                <button
                  type="button"
                  aria-label={`Show pinyin for ${cell.character}`}
                  aria-pressed={isRevealed}
                  onClick={() => toggleRevealed(index)}
                  className="cursor-pointer outline-offset-2 hover:underline hover:decoration-dotted hover:decoration-plum hover:underline-offset-4"
                >
                  {cell.character}
                </button>
              ) : (
                <span>{cell.character}</span>
              )}
              {showPinyin && cell.syllable ? (
                <span
                  data-testid="cell-pinyin"
                  className="mt-0.5 font-display text-[9px] font-normal leading-3"
                >
                  <TonePinyin
                    pinyinMarked={cell.syllable}
                    tones={tonesFromMarkedPinyin(cell.syllable)}
                  />
                </span>
              ) : null}
            </span>
          );
        })}
      </span>

      {!aligned && !blankIsValid && pinyinMarked.trim() ? (
        <span aria-hidden="true" className="mt-1.5 block font-display text-sm leading-5">
          <TonePinyin
            pinyinMarked={pinyinMarked}
            tones={tonesFromMarkedPinyin(pinyinMarked)}
          />
        </span>
      ) : null}
    </span>
  );
}
