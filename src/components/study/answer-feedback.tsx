import type { AnswerResponse } from "@/components/api-types";
import { Button, Spinner } from "@/components/button";
import { CheckIcon } from "@/components/icons";
import { ToneLegend, TonePinyin } from "@/components/study/tone-pinyin";

interface AnswerFeedbackProps {
  result: AnswerResponse;
  isFinishing: boolean;
  onNext: () => void;
}

export function AnswerFeedback({
  result,
  isFinishing,
  onNext,
}: AnswerFeedbackProps) {
  const answer = result.correctAnswer;

  return (
    <section aria-label="Answer feedback" className="animate-rise-in">
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={`flex items-start gap-3 rounded-2xl border px-5 py-4 ${
          result.correct
            ? "border-emerald-200 bg-emerald-100/80 text-emerald-950"
            : "border-rose-200 bg-rose-50 text-rose-950"
        }`}
      >
        <span
          aria-hidden="true"
          className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full ${
            result.correct
              ? "bg-emerald-800 text-white"
              : "bg-rose-700 text-white"
          }`}
        >
          {result.correct ? <CheckIcon className="size-4" /> : "×"}
        </span>
        <div>
          <h2 className="text-sm font-bold">
            {result.correct ? "That’s right." : "Not quite."}
          </h2>
          <p className="mt-1 text-sm leading-6 opacity-80">
            {result.correct
              ? "Take a moment to review the answer below."
              : "Review the answer now. This question will return later in the session."}
          </p>
        </div>
      </div>

      <article className="mt-4 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-[0_18px_55px_-30px_rgba(68,64,60,0.38)] sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-stone-500">
          Answer details
        </p>
        <p
          lang="zh-CN"
          className="mt-5 break-words text-center font-hanzi text-5xl font-medium leading-tight tracking-wide text-stone-950 sm:text-6xl"
        >
          {answer.simplified}
        </p>

        <dl className="mt-8 space-y-5">
          <div className="grid grid-cols-[5.5rem_1fr] items-baseline gap-3">
            <dt className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Traditional
            </dt>
            <dd lang="zh-Hant" className="font-hanzi text-2xl text-stone-800">
              {answer.traditional}
            </dd>
          </div>
          <div className="grid grid-cols-[5.5rem_1fr] items-baseline gap-3">
            <dt className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Pinyin
            </dt>
            <dd className="min-w-0 text-xl leading-8">
              <TonePinyin
                pinyinMarked={answer.pinyinMarked}
                tones={answer.tones}
              />
            </dd>
          </div>
        </dl>

        <div className="mt-7 border-t border-stone-200/80 pt-6">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
            Meanings
          </h3>
          <ul className="mt-3 space-y-2.5">
            {answer.definitions.map((definition, index) => (
              <li
                key={`${definition}-${index}`}
                className="flex gap-3 text-sm leading-6 text-stone-700"
              >
                <span
                  aria-hidden="true"
                  className="mt-[0.65rem] size-1 shrink-0 rounded-full bg-emerald-600"
                />
                {definition}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-7">
          <ToneLegend />
        </div>
      </article>

      <Button className="mt-5 w-full" onClick={onNext} disabled={isFinishing}>
        {isFinishing ? <Spinner /> : null}
        {isFinishing ? "Finishing…" : "Next"}
      </Button>
    </section>
  );
}
