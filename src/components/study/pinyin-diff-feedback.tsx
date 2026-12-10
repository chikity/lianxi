import {
  normalizeTypedPinyin,
  pinyinDiff,
} from "@/lib/srs/pinyin";
import type { CorrectAnswer } from "@/components/api-types";
import { TonePinyin } from "@/components/study/tone-pinyin";

interface PinyinDiffFeedbackProps {
  userInput: string;
  answer: CorrectAnswer;
}

function expectedNumberedPinyin(answer: CorrectAnswer): string {
  return normalizeTypedPinyin(answer.pinyinMarked)
    .map(
      (part, index) =>
        `${part.syllable}${answer.tones[index] ?? part.tone ?? 0}`,
    )
    .join(" ");
}

export function PinyinDiffFeedback({
  userInput,
  answer,
}: PinyinDiffFeedbackProps) {
  const diff = pinyinDiff(userInput, expectedNumberedPinyin(answer));
  const itemCount = Math.max(diff.user.length, diff.expected.length);
  const tonesOnly =
    itemCount > 0 &&
    diff.syllableOk.every(Boolean) &&
    diff.toneOk.some((ok) => !ok);

  return (
    <section
      aria-label="Pinyin answer comparison"
      className="mt-5 rounded-[16px_22px_14px_20px] border-2 border-plum bg-cream p-5 shadow-[4px_5px_0_var(--tangerine)]"
    >
      <h2 className="font-display text-2xl font-normal leading-tight text-plum">
        {diff.correct
          ? "Those sounds line up."
          : tonesOnly
            ? "So close — the tones slipped."
            : "Nearly — a few sounds wandered."}
      </h2>

      <p className="mt-5 text-[11px] font-extrabold uppercase tracking-[0.1em] text-plum-soft">
        You typed
      </p>
      <ol className="mt-2 flex flex-wrap gap-2">
        {Array.from({ length: itemCount }, (_, index) => {
          const user = diff.user[index];
          const lettersOk = diff.syllableOk[index] === true;
          const toneOk = diff.toneOk[index] === true;
          const isMissing = user === undefined;
          const isExtra = index >= diff.expected.length;
          const isCorrect = lettersOk && toneOk && !isMissing && !isExtra;

          return (
            <li
              key={`${user?.syllable ?? "missing"}-${index}`}
              className={`min-w-[4.25rem] rounded-[10px_13px_9px_12px] border-2 px-2.5 py-2 text-center ${
                isCorrect
                  ? "border-[var(--tone-1)] bg-pistachio/60"
                  : "border-plum/25 bg-butter-light/65"
              }`}
            >
              <div className="flex items-center justify-center gap-1.5 font-display text-xl text-plum">
                <span>{user?.syllable ?? "—"}</span>
                {isCorrect ? (
                  <span className="tone-1 font-sans text-sm font-extrabold">
                    <span aria-hidden="true">✓</span>
                    <span className="sr-only">correct</span>
                  </span>
                ) : null}
              </div>

              {!isCorrect ? (
                <div className="mt-1.5 flex flex-wrap justify-center gap-1 font-sans text-[9px] font-extrabold text-plum">
                  {isMissing ? (
                    <span className="rounded-full bg-lilac px-1.5 py-0.5">missing</span>
                  ) : null}
                  {isExtra ? (
                    <span className="rounded-full bg-pink px-1.5 py-0.5">extra</span>
                  ) : null}
                  {!isMissing && !isExtra && !lettersOk ? (
                    <span className="rounded-full bg-pink px-1.5 py-0.5">
                      letters<span className="sr-only"> differ</span>
                    </span>
                  ) : null}
                  {!isMissing && !isExtra && !toneOk ? (
                    <span className="rounded-full bg-lilac px-1.5 py-0.5">
                      tone<span className="sr-only"> differs</span>
                    </span>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>

      <div className="mt-5 border-t-[1.5px] border-dashed border-plum/30 pt-4">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-plum-soft">
          Correct pinyin
        </p>
        <p className="mt-1.5 font-display text-2xl leading-8">
          <TonePinyin
            pinyinMarked={answer.pinyinMarked}
            tones={answer.tones}
          />
        </p>
      </div>
    </section>
  );
}
