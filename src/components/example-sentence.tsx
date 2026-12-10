import type { SentenceView } from "@/components/api-types";
import { tonesFromMarkedPinyin } from "@/components/pinyin-utils";
import { TonePinyin } from "@/components/study/tone-pinyin";

const syllableCharacter = /[\u3005\u3006\u303b\u3400-\u9fff\u{20000}-\u{2a6df}]/u;
const matchTints = ["#f3dfa5", "#ded3e8", "#dce7c3", "#f3cbc2", "#ead7bd"];

export interface CharacterCell {
  character: string;
  syllable: string | null;
  showPinyin: boolean;
}

export function alignSentenceCharacters(
  sentence: Pick<SentenceView, "chinese" | "pinyinMarked" | "charKnown">,
): CharacterCell[] | null {
  const characters = Array.from(sentence.chinese);
  const syllables = sentence.pinyinMarked.trim().split(/\s+/).filter(Boolean);

  if (characters.length === 0 || characters.length !== sentence.charKnown.length) {
    return null;
  }

  const syllableCharacterCount = characters.filter((character) =>
    syllableCharacter.test(character),
  ).length;

  if (syllableCharacterCount !== syllables.length) {
    return null;
  }

  let syllableIndex = 0;

  return characters.map((character, index) => {
    if (!syllableCharacter.test(character)) {
      return { character, syllable: null, showPinyin: false };
    }

    const syllable = syllables[syllableIndex] ?? "";
    syllableIndex += 1;

    return {
      character,
      syllable,
      showPinyin: sentence.charKnown[index] === false,
    };
  });
}

interface EnglishWash {
  start: number;
  end: number;
  tint: string;
}

interface MatchDecoration {
  chinese: Map<number, string>;
  english: EnglishWash[];
}

function findTokenRange(
  characters: string[],
  tokenWord: string,
  cursor: number,
): { start: number; end: number } | null {
  const tokenCharacters = Array.from(tokenWord);
  if (tokenCharacters.length === 0) return null;

  for (let start = cursor; start <= characters.length - tokenCharacters.length; start++) {
    const matches = tokenCharacters.every(
      (character, index) => characters[start + index] === character,
    );
    if (matches) return { start, end: start + tokenCharacters.length };
  }

  return null;
}

function buildMatchDecoration(
  sentence: SentenceView,
  englishWords: string[],
): MatchDecoration | null {
  const tokens = sentence.tokens;
  const alignment = sentence.alignment;

  if (
    !tokens ||
    !alignment ||
    tokens.length === 0 ||
    tokens.length !== alignment.length
  ) {
    return null;
  }

  const characters = Array.from(sentence.chinese);
  const pairs: {
    start: number;
    end: number;
    englishStart: number;
    englishEnd: number;
  }[] = [];
  const coveredEnglishIndexes = new Set<number>();
  let cursor = 0;

  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (!token) return null;

    const range = findTokenRange(characters, token.word, cursor);
    if (!range) return null;
    cursor = range.end;

    const englishSpan = alignment[index];
    if (englishSpan === null || englishSpan === undefined) continue;
    // Legacy numeric alignment entries are deliberately unusable.
    if (typeof englishSpan !== "object") return null;

    const { start, length } = englishSpan;
    const end = start + length;
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(length) ||
      start < 0 ||
      length < 1 ||
      end > englishWords.length
    ) {
      return null;
    }

    // Never reuse an English word: drop just this pair, keep the rest.
    let conflicts = false;
    for (let englishIndex = start; englishIndex < end; englishIndex++) {
      if (coveredEnglishIndexes.has(englishIndex)) {
        conflicts = true;
        break;
      }
    }
    if (conflicts) continue;

    // Punctuation and other non-hanzi tokens never participate in a wash.
    if (!Array.from(token.word).some((character) => syllableCharacter.test(character))) {
      continue;
    }

    for (let englishIndex = start; englishIndex < end; englishIndex++) {
      coveredEnglishIndexes.add(englishIndex);
    }
    pairs.push({ ...range, englishStart: start, englishEnd: end });
  }

  if (pairs.length === 0) return null;

  const decoration: MatchDecoration = {
    chinese: new Map(),
    english: [],
  };

  pairs.forEach((pair, pairIndex) => {
    const tint = matchTints[pairIndex % matchTints.length] ?? matchTints[0];
    if (!tint) return;

    decoration.english.push({
      start: pair.englishStart,
      end: pair.englishEnd,
      tint,
    });
    for (let index = pair.start; index < pair.end; index++) {
      const character = characters[index];
      if (character && syllableCharacter.test(character)) {
        decoration.chinese.set(index, tint);
      }
    }
  });

  return decoration;
}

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
          <div aria-hidden="true" className="flex flex-wrap items-start font-hanzi text-[1.65rem] font-medium leading-tight text-plum">
            {cells.map((cell, index) => {
              const tint = decoration?.chinese.get(index);
              return (
                <span key={`${cell.character}-${index}`} className="inline-flex flex-col items-center whitespace-pre">
                  <span
                    className="rounded-[4px]"
                    style={tint ? { backgroundColor: tint } : undefined}
                  >
                    {cell.character}
                  </span>
                  {cell.showPinyin && cell.syllable ? (
                    <span className="mt-0.5 font-display text-[9px] font-normal leading-3">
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
