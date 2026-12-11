"use client";

import { useState } from "react";

import type { SentenceView } from "@/components/api-types";
import { tonesFromMarkedPinyin } from "@/components/pinyin-utils";
import { TonePinyin } from "@/components/study/tone-pinyin";

import {
  alignSentenceCharacters,
  buildMatchDecoration,
  type CharacterCell,
} from "@/lib/sentence-decoration";

export { alignSentenceCharacters };
export type { CharacterCell };


interface ExampleSentenceProps {
  sentence: SentenceView;
  showLevel?: boolean;
}

export function ExampleSentence({
  sentence,
  showLevel = false,
}: ExampleSentenceProps) {
  const cells = alignSentenceCharacters(sentence);
  const englishWords = sentence.translationEn.trim().split(/\s+/).filter(Boolean);
  const decoration = cells ? buildMatchDecoration(sentence, englishWords) : null;
  const [revealed, setRevealed] = useState<Set<number>>(new Set());

  function toggleRevealed(index: number) {
    setRevealed((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  const hasRevealable = cells?.some(
    (cell) => !cell.showPinyin && cell.syllable !== null,
  ) ?? false;

  // Punctuation and other non-syllable characters attach to the preceding
  // character's render group, so a wrapping line can never strand the
  // sentence-final 。 on its own line.
  const renderGroups =
    cells === null
      ? null
      : cells.reduce<Array<{ cell: CharacterCell; index: number; trailing: string }>>(
          (groups, cell, index) => {
            if (cell.syllable === null && groups.length > 0) {
              groups[groups.length - 1].trailing += cell.character;
              return groups;
            }
            groups.push({ cell, index, trailing: "" });
            return groups;
          },
          [],
        );

  return (
    <figure
      aria-label="example sentence with translation"
      className="relative rounded-b-[6px] border-t-[1.5px] border-dashed border-plum/25 bg-cream/55 px-3 py-3"
    >
      <span className="sr-only">{sentence.chinese}</span>

      {showLevel ? (
        <span className="absolute right-2 top-2 rounded border border-plum/35 bg-cream px-1.5 py-0.5 text-[9px] font-extrabold text-plum-soft">
          HSK {sentence.hskLevel}
        </span>
      ) : null}

      <div className={showLevel ? "pr-12" : undefined}>
        {cells ? (
          <div
            aria-hidden={hasRevealable ? undefined : true}
            className="flex flex-wrap items-start font-hanzi text-[1.65rem] font-medium leading-tight text-plum"
          >
            {renderGroups?.map(({ cell, index, trailing }) => {
              const tint = decoration?.chinese.get(index);
              const tintStyle = tint
                ? { backgroundColor: tint }
                : undefined;
              const isRevealed = revealed.has(index);
              const showPinyin = cell.showPinyin || isRevealed;
              const canReveal =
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
                      className="cursor-pointer rounded-[4px] outline-offset-2 hover:underline hover:decoration-dotted hover:decoration-plum hover:underline-offset-4"
                      style={tintStyle}
                    >
                      {cell.character}
                      {trailing ? <span>{trailing}</span> : null}
                    </button>
                  ) : (
                    <span className="rounded-[4px]" style={tintStyle}>
                      {cell.character}
                      {trailing ? <span>{trailing}</span> : null}
                    </span>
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
          </div>
        ) : (
          <div aria-hidden="true">
            <div className="font-hanzi text-[1.65rem] font-medium leading-tight text-plum">
              {sentence.chinese}
            </div>
            {sentence.pinyinMarked.trim() ? (
              <div className="mt-1.5 font-display text-sm leading-5">
                <TonePinyin
                  pinyinMarked={sentence.pinyinMarked}
                  tones={tonesFromMarkedPinyin(sentence.pinyinMarked)}
                />
              </div>
            ) : null}
          </div>
        )}
      </div>

      <figcaption className="mt-2 text-xs font-semibold leading-5 text-plum-soft">
        {decoration ? (
          englishWords.map((word, index) => {
            const tint = decoration.english.find(
              (wash) => index >= wash.start && index < wash.end,
            )?.tint;
            return (
              <span key={`${word}-${index}`}>
                <span
                  className={tint ? "rounded-[4px] px-1 py-0.5" : undefined}
                  style={tint ? { backgroundColor: tint } : undefined}
                >
                  {word}
                </span>
                {index < englishWords.length - 1 ? " " : null}
              </span>
            );
          })
        ) : (
          sentence.translationEn
        )}
      </figcaption>
    </figure>
  );
}
