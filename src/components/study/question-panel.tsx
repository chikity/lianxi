"use client";

import { useId, useState, type FormEvent } from "react";
import type { Question } from "@/components/api-types";
import { Button, Spinner } from "@/components/button";
import { EyeIcon } from "@/components/icons";
import { HandwritingAnswer } from "@/components/study/handwriting-answer";
import { SentencePrompt } from "@/components/sentence-prompt";

function instructionFor(question: Question): string {
  switch (question.vector) {
    case "hanzi→pinyin":
      return "How do you pronounce this?";
    case "hanzi→meaning":
      return "What does this mean?";
    case "meaning→hanzi":
      return question.inputMode === "mc"
        ? "Choose the Chinese that matches this meaning."
        : "Write the Chinese for this meaning.";
    case "reading":
      return "Give the reading.";
    case "meaning":
      return "What does this mean?";
  }
}

function containsHanzi(text: string): boolean {
  return /[\u3400-\u9fff]/u.test(text);
}

interface QuestionPanelProps {
  question: Question;
  isSubmitting: boolean;
  error: string | null;
  onAnswer: (answer: string) => void;
}

export function QuestionPanel({
  question,
  isSubmitting,
  error,
  onAnswer,
}: QuestionPanelProps) {
  const inputId = useId();
  const [answer, setAnswer] = useState("");
  const [choicesVisible, setChoicesVisible] = useState(false);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const promptIsHanzi = containsHanzi(question.prompt);
  const isSentencePrompt = question.sentenceCharKnown !== undefined;
  const writingStrokeData =
    question.inputMode === "write" &&
    process.env.NEXT_PUBLIC_FF_HANDWRITING === "1"
      ? question.strokeData ?? null
      : null;
  const recallNote =
    question.inputMode === "pinyin"
      ? "go on, say it out loud"
      : question.inputMode === "hanzi"
        ? "picture the strokes first"
        : "let your memory go first";

  function submitTextAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedAnswer = answer.trim();

    if (!trimmedAnswer || isSubmitting) {
      return;
    }

    onAnswer(trimmedAnswer);
  }

  function chooseOption(id: string) {
    if (isSubmitting) {
      return;
    }

    setSelectedOption(id);
    onAnswer(id);
  }

  return (
    <section
      aria-labelledby="question-prompt"
      aria-busy={isSubmitting}
      className="relative rounded-[28px_18px_26px_17px] border-2 border-plum bg-cream p-6 shadow-[6px_7px_0_var(--tangerine)] sm:p-7"
    >
      <span
        aria-hidden="true"
        className="absolute -top-4 right-4 rotate-4 rounded-[50%] border-2 border-plum bg-pistachio px-3 py-1.5 font-note text-[10px] font-semibold text-plum"
      >
        {writingStrokeData ? "pen ready, memory first" : "brain first, choices later"}
      </span>

      {!writingStrokeData ? (
        <div className="pb-6 pt-4 text-center">
          {question.inputMode !== "write" ? (
            <p className="text-left font-display text-[23px] font-normal leading-7 text-plum">
              {isSentencePrompt
                ? question.blank
                  ? "Choose the missing word."
                  : "Choose the English translation."
                : instructionFor(question)}
            </p>
          ) : null}
          <h2
            id="question-prompt"
            lang={promptIsHanzi ? "zh-CN" : undefined}
            className={`whitespace-pre-line text-balance text-plum ${
              isSentencePrompt
                ? "my-7 font-hanzi text-[1.65rem] font-medium leading-relaxed"
                : promptIsHanzi
                  ? "my-8 font-hanzi text-[5.75rem] font-medium leading-none tracking-wide sm:text-[6rem]"
                  : "my-10 font-display text-[2rem] font-normal leading-snug"
            }`}
          >
            {isSentencePrompt ? (
              <SentencePrompt
                chinese={question.prompt}
                pinyinMarked={question.pinyin ?? ""}
                charKnown={question.sentenceCharKnown ?? []}
                blank={question.blank}
              />
            ) : (
              question.prompt
            )}
          </h2>
          {question.inputMode === "write" && question.pinyin ? (
            <p className="-mt-5 text-sm font-semibold text-plum-soft">
              Pinyin hint · <span lang="zh-Latn-pinyin">{question.pinyin}</span>
            </p>
          ) : null}
          <p className="-mt-2 -rotate-2 font-note text-xs font-semibold text-tangerine">
            {recallNote}
          </p>
        </div>
      ) : null}

      {writingStrokeData ? (
        <HandwritingAnswer
          prompt={question.prompt}
          pinyin={question.pinyin}
          strokeData={writingStrokeData}
          isSubmitting={isSubmitting}
          onComplete={onAnswer}
        />
      ) : question.inputMode === "mc" ? (
        <div>
          {!choicesVisible ? (
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => setChoicesVisible(true)}
              disabled={isSubmitting}
            >
              <EyeIcon />
              Show choices
            </Button>
          ) : (
            <fieldset>
              <legend className="sr-only">Answer choices</legend>
              <div className="grid gap-3">
                {(question.options ?? []).map((option, index) => {
                  const isSelected = selectedOption === option.id;
                  const optionIsHanzi = containsHanzi(option.text);

                  return (
                    <button
                      key={option.id}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => chooseOption(option.id)}
                      lang={optionIsHanzi ? "zh-CN" : undefined}
                      className={`flex min-h-13 w-full items-center gap-3 rounded-[13px_16px_12px_15px] border-2 border-plum px-4 py-3 text-left text-base font-bold text-plum transition-[transform,background-color] duration-150 hover:-translate-y-px disabled:cursor-wait ${
                        isSelected ? "bg-pistachio" : "bg-cream-light hover:bg-butter-light"
                      } disabled:opacity-65`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                          isSelected
                            ? "bg-plum text-cream"
                            : "bg-butter-light text-plum"
                        }`}
                      >
                        {String.fromCharCode(65 + index)}
                      </span>
                      <span
                        className={`min-w-0 flex-1 whitespace-normal break-words ${
                          optionIsHanzi
                            ? isSentencePrompt
                              ? "font-hanzi text-lg font-medium leading-6"
                              : "font-hanzi text-xl font-medium"
                            : isSentencePrompt
                              ? "text-sm leading-6"
                              : "leading-6"
                        }`}
                      >
                        {option.text}
                      </span>
                      {isSelected && isSubmitting ? (
                        <Spinner className="ml-auto shrink-0" />
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {(question.options ?? []).length === 0 ? (
                <p className="rounded-[12px] border-2 border-dashed border-plum/40 bg-butter-light px-4 py-3 text-sm font-semibold leading-6 text-plum-soft">
                  No choices were provided for this question.
                </p>
              ) : null}
            </fieldset>
          )}
        </div>
      ) : (
        <form onSubmit={submitTextAnswer}>
          <label
            htmlFor={inputId}
            className="block text-xs font-extrabold text-plum"
          >
            {question.inputMode === "pinyin" ? "Your pinyin" : "Your hanzi"}
          </label>
          <input
            id={inputId}
            name="answer"
            type="text"
            required
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            disabled={isSubmitting}
            lang={question.inputMode === "hanzi" || question.inputMode === "write" ? "zh-CN" : undefined}
            placeholder={
              question.inputMode === "pinyin"
                ? "type pinyin — nǐ hǎo or ni3 hao3"
                : "Type the Chinese characters"
            }
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            className={`mt-2 h-13 w-full rounded-[13px_16px_12px_15px] border-2 border-plum bg-cream-light px-4 text-plum placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-plum-soft/75 transition-[background-color,box-shadow] hover:bg-[var(--input-focus)] focus:bg-[var(--input-focus)] disabled:cursor-not-allowed disabled:opacity-60 ${
              question.inputMode === "hanzi"
                ? "font-hanzi text-xl"
                : "font-display text-2xl"
            }`}
          />
          <p className="mt-2 text-[11px] font-semibold leading-5 text-plum-soft">
            {question.inputMode === "pinyin"
              ? "Marked or numbered tones both work."
              : "Use your usual Chinese keyboard or IME."}
          </p>
          {question.inputMode === "write" ? (
            <p className="mt-2 rounded-lg bg-butter-light/70 px-3 py-2 text-[11px] font-bold leading-5 text-plum">
              The writing pad is resting for this round. Type the character instead.
            </p>
          ) : null}
          <Button
            type="submit"
            variant="accent"
            className="mt-4 w-full"
            disabled={isSubmitting || answer.trim().length === 0}
          >
            {isSubmitting ? <Spinner /> : null}
            {isSubmitting ? "Checking…" : "That’s my answer"}
          </Button>
        </form>
      )}

      <div aria-live="polite">
        {error ? (
          <p
            role="alert"
            className="mt-4 rounded-[12px_15px_11px_14px] border-2 border-danger bg-danger-soft px-4 py-3 text-sm font-bold leading-6 text-danger"
          >
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
