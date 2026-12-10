import type { AnswerResponse, InputMode } from "@/components/api-types";
import { AudioSlot } from "@/components/audio-slot";
import { Button, Spinner } from "@/components/button";
import { ExampleSentence } from "@/components/example-sentence";
import { tonesFromMarkedPinyin } from "@/components/pinyin-utils";
import { PinyinDiffFeedback } from "@/components/study/pinyin-diff-feedback";
import { ToneLegend, TonePinyin } from "@/components/study/tone-pinyin";
import { WordDetailsButton } from "@/components/term-sheet/word-details-button";

export interface SubmittedAnswer {
  value: string;
  inputMode: InputMode;
}

interface AnswerFeedbackProps {
  result: AnswerResponse;
  submission: SubmittedAnswer | null;
  isFinishing: boolean;
  onNext: () => void;
}

export function AnswerFeedback({
  result,
  submission,
  isFinishing,
  onNext,
}: AnswerFeedbackProps) {
  const answer = result.correctAnswer;
  const isSentenceAnswer = answer.tones.length === 0 && answer.charKnown !== undefined;
  const typedPinyinAnswer =
    !result.correct && submission?.inputMode === "pinyin"
      ? submission.value
      : null;

  return (
    <section aria-label="Answer feedback" className="animate-rise-in">
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={`relative mr-1.5 flex items-start gap-3 border-2 border-plum px-5 py-4 text-plum shadow-[4px_5px_0_var(--plum)] ${
          result.correct
            ? "-rotate-[0.55deg] rounded-[18px_24px_16px_22px] bg-pistachio"
            : typedPinyinAnswer !== null
              ? "rotate-[0.3deg] rounded-[22px_16px_24px_18px] bg-butter-light"
              : "rotate-[0.4deg] rounded-[22px_16px_24px_18px] bg-pink"
        }`}
      >
        <span
          aria-hidden="true"
          className={`mt-0.5 flex size-7 shrink-0 items-center justify-center font-display text-2xl ${
            result.correct ? "animate-stamp-in text-tangerine" : "text-plum"
          }`}
        >
          {result.correct ? "✳" : "↺"}
        </span>
        <div className="pr-3">
          <h2 className="font-display text-2xl font-normal leading-tight">
            {result.correct
              ? "Nice one — that’s it."
              : typedPinyinAnswer !== null
                ? "So close — let’s compare."
                : "Not quite — we’ll bring it back."}
          </h2>
          <p className="mt-1 text-sm font-bold leading-6 text-plum-soft">
            {result.correct
              ? "That one landed. Take a second with the details."
              : typedPinyinAnswer !== null
                ? "A small adjustment will get it there. This one will return later."
                : "Read the answer once, then keep going. This question will return later."}
          </p>
        </div>
      </div>

      {typedPinyinAnswer !== null ? (
        <PinyinDiffFeedback userInput={typedPinyinAnswer} answer={answer} />
      ) : null}

      <article className="mt-5 rounded-[17px_25px_15px_22px] border-2 border-plum bg-cream p-6 shadow-[5px_6px_0_var(--plum)] sm:p-7">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-note text-[11px] font-semibold text-plum">
              {isSentenceAnswer ? "SENTENCE IN CONTEXT" : "A CLOSER LOOK"}
            </p>
            {isSentenceAnswer ? (
              <div className="mt-4">
                <ExampleSentence
                  sentence={{
                    id: "answer-sentence",
                    chinese: answer.simplified,
                    traditional: answer.traditional,
                    pinyinMarked: answer.pinyinMarked,
                    translationEn: answer.definitions[0] ?? "",
                    hskLevel: 0,
                    charKnown: answer.charKnown ?? [],
                  }}
                />
              </div>
            ) : (
              <WordDetailsButton
                simplified={answer.simplified}
                className="mt-4 text-[4.75rem] leading-[1.05]"
              />
            )}
          </div>
          <span
            aria-hidden="true"
            lang="zh-CN"
            className="flex size-10 shrink-0 rotate-5 items-center justify-center rounded-[9px_6px_8px_7px] border-2 border-plum bg-tangerine font-hanzi text-xl text-plum"
          >
            练
          </span>
        </div>

        <dl>
          <div className="grid grid-cols-[5.75rem_1fr] items-baseline gap-3 border-t-[1.5px] border-dashed border-plum/30 py-3">
            <dt className="text-xs font-extrabold text-plum-soft">Traditional</dt>
            <dd lang="zh-Hant" className="font-hanzi text-[1.65rem] font-medium text-plum">
              {answer.traditional}
            </dd>
          </div>
          <div className="grid grid-cols-[5.75rem_1fr] items-baseline gap-3 border-t-[1.5px] border-dashed border-plum/30 py-3">
            <dt className="text-xs font-extrabold text-plum-soft">Pinyin</dt>
            <dd className="min-w-0 font-display text-[1.65rem] font-normal leading-8">
              <div className="flex flex-wrap items-center gap-3">
                <TonePinyin
                  pinyinMarked={answer.pinyinMarked}
                  tones={isSentenceAnswer ? tonesFromMarkedPinyin(answer.pinyinMarked) : answer.tones}
                />
                <AudioSlot simplified={answer.simplified} />
              </div>
            </dd>
          </div>
        </dl>

        {!isSentenceAnswer ? (
          <div className="mt-5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-plum-soft">
              Meanings
            </h3>
            <ul className="mt-3 flex flex-wrap gap-2">
              {answer.definitions.map((definition, index) => (
                <li
                  key={`${definition}-${index}`}
                  className="rounded-[7px_10px_6px_9px] bg-butter-light px-3 py-1.5 text-sm font-bold leading-6 text-plum"
                >
                  {definition}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-6">
          <ToneLegend />
        </div>

        {answer.exampleSentences && answer.exampleSentences.length > 0 ? (
          <section aria-label="Example sentences" className="mt-6">
            <h3 className="font-display text-2xl font-normal text-plum">In a sentence</h3>
            <div className="mt-3 grid gap-3">
              {answer.exampleSentences.slice(0, 2).map((sentence) => (
                <ExampleSentence key={sentence.id} sentence={sentence} />
              ))}
            </div>
          </section>
        ) : null}
      </article>

      <Button
        className="ml-2 mt-6 w-[calc(100%-0.5rem)]"
        onClick={onNext}
        disabled={isFinishing}
      >
        {isFinishing ? <Spinner /> : null}
        {isFinishing ? "Finishing…" : "On to the next one"}
        {!isFinishing ? <span aria-hidden="true" className="text-butter">→</span> : null}
      </Button>
    </section>
  );
}
