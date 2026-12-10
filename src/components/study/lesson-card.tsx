import type { CorrectAnswer } from "@/components/api-types";
import { AudioSlot } from "@/components/audio-slot";
import { Button } from "@/components/button";
import { ExampleSentence } from "@/components/example-sentence";
import { SentencePrompt } from "@/components/sentence-prompt";
import { TonePinyin } from "@/components/study/tone-pinyin";
import { WordDetailsButton } from "@/components/term-sheet/word-details-button";

interface LessonCardProps {
  details: CorrectAnswer;
  onContinue: () => void;
}

export function LessonCard({ details, onContinue }: LessonCardProps) {
  const isSentence = details.charKnown !== undefined && details.tones.length === 0;

  return (
    <section
      aria-labelledby="lesson-title"
      className="animate-rise-in relative rounded-[24px_18px_27px_16px] border-2 border-plum bg-cream p-6 shadow-[6px_7px_0_var(--plum)] sm:p-7"
    >
      <span
        aria-hidden="true"
        className="absolute -top-4 right-5 -rotate-3 rounded-[50%] border-2 border-plum bg-pink px-4 py-1.5 font-note text-[10px] font-semibold text-plum"
      >
        NEW ONE FOR YOU
      </span>

      <div className="pt-3 text-center">
        <h2 id="lesson-title" className="font-display text-[2rem] font-normal leading-tight text-plum">
          Meet something new.
        </h2>
        <p className="mt-2 text-sm font-semibold leading-6 text-plum-soft">
          Take a quiet look first. Practice comes next.
        </p>
      </div>

      <div className="my-8 text-center">
        {isSentence ? (
          <>
            <SentencePrompt
              chinese={details.simplified}
              pinyinMarked={details.pinyinMarked}
              charKnown={details.charKnown ?? []}
              className="justify-center"
            />
            <p className="mt-4 text-sm font-semibold leading-6 text-plum-soft">
              {details.definitions[0] ?? ""}
            </p>
          </>
        ) : (
          <WordDetailsButton
            simplified={details.simplified}
            className="text-[5rem] leading-[1.05]"
          />
        )}
      </div>

      {!isSentence ? (
        <>
          <dl>
            <div className="grid grid-cols-[5.75rem_1fr] items-baseline gap-3 border-t-[1.5px] border-dashed border-plum/30 py-3">
              <dt className="text-xs font-extrabold text-plum-soft">Traditional</dt>
              <dd lang="zh-Hant" className="font-hanzi text-[1.65rem] font-medium text-plum">
                {details.traditional}
              </dd>
            </div>
            <div className="grid grid-cols-[5.75rem_1fr] items-baseline gap-3 border-t-[1.5px] border-dashed border-plum/30 py-3">
              <dt className="text-xs font-extrabold text-plum-soft">Pinyin</dt>
              <dd className="min-w-0 font-display text-[1.65rem] font-normal leading-8">
                <div className="flex flex-wrap items-center gap-3">
                  <TonePinyin
                    pinyinMarked={details.pinyinMarked}
                    tones={details.tones}
                  />
                  <AudioSlot simplified={details.simplified} />
                </div>
              </dd>
            </div>
          </dl>

          <div className="mt-5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-plum-soft">
              Meanings
            </h3>
            <ul className="mt-3 flex flex-wrap gap-2">
              {details.definitions.map((definition, index) => (
                <li
                  key={`${definition}-${index}`}
                  className="rounded-[7px_10px_6px_9px] bg-butter-light px-3 py-1.5 text-sm font-bold leading-6 text-plum"
                >
                  {definition}
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : null}

      {details.exampleSentences && details.exampleSentences.length > 0 ? (
        <section aria-label="Example sentences" className="mt-6">
          <h3 className="font-display text-2xl font-normal text-plum">In a sentence</h3>
          <div className="mt-3 grid gap-3">
            {details.exampleSentences.slice(0, 2).map((sentence) => (
              <ExampleSentence key={sentence.id} sentence={sentence} />
            ))}
          </div>
        </section>
      ) : null}

      <p className="mt-6 -rotate-1 text-center font-note text-xs font-medium text-plum">
        A first hello, then a little recall.
      </p>
      <Button variant="accent" className="mt-5 w-full" onClick={onContinue}>
        Got it — let’s practice
        <span aria-hidden="true">→</span>
      </Button>
    </section>
  );
}
