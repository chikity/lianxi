"use client";

import { useId, useState, type FormEvent } from "react";
import type { Question } from "@/components/api-types";
import { Button, Spinner } from "@/components/button";
import { EyeIcon } from "@/components/icons";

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
      className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-[0_18px_55px_-30px_rgba(68,64,60,0.38)] sm:p-8"
    >
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800">
          Recall first
        </p>
        <span className="text-xs text-stone-500">Answer stays hidden</span>
      </div>

      <div className="py-10 text-center sm:py-12">
        <p className="text-sm leading-6 text-stone-500">
          {instructionFor(question)}
        </p>
        <h2
          id="question-prompt"
          lang={promptIsHanzi ? "zh-CN" : undefined}
          className={`mt-5 whitespace-pre-line text-balance text-stone-950 ${
            promptIsHanzi
              ? "font-hanzi text-5xl font-medium leading-tight tracking-wide sm:text-6xl"
              : "font-display text-3xl font-semibold leading-snug"
          }`}
        >
          {question.prompt}
        </h2>
      </div>

      {question.inputMode === "mc" ? (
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
              <div className="grid gap-2.5">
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
                      className={`flex min-h-13 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-base transition-colors disabled:cursor-wait ${
                        isSelected
                          ? "border-emerald-600 bg-emerald-50 text-emerald-950"
                          : "border-stone-300 bg-white text-stone-800 hover:border-emerald-400 hover:bg-emerald-50/40"
                      } disabled:opacity-70`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                          isSelected
                            ? "bg-emerald-800 text-white"
                            : "bg-stone-100 text-stone-500"
                        }`}
                      >
                        {String.fromCharCode(65 + index)}
                      </span>
                      <span
                        className={optionIsHanzi ? "font-hanzi text-xl" : "leading-6"}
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
                <p className="rounded-xl bg-stone-100 px-4 py-3 text-sm leading-6 text-stone-600">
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
            className="block text-sm font-semibold text-stone-800"
          >
            Your answer
          </label>
          <input
            id={inputId}
            name="answer"
            type="text"
            required
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            disabled={isSubmitting}
            lang={question.inputMode === "hanzi" ? "zh-CN" : undefined}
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
            className={`mt-2 h-13 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-4 text-stone-950 placeholder:text-sm placeholder:text-stone-500 transition-colors hover:border-stone-400 focus:border-emerald-700 focus:bg-white disabled:cursor-not-allowed disabled:opacity-60 ${
              question.inputMode === "hanzi" ? "font-hanzi text-xl" : "text-base"
            }`}
          />
          <Button
            type="submit"
            className="mt-4 w-full"
            disabled={isSubmitting || answer.trim().length === 0}
          >
            {isSubmitting ? <Spinner /> : null}
            {isSubmitting ? "Checking…" : "Check answer"}
          </Button>
        </form>
      )}

      <div aria-live="polite">
        {error ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-800"
          >
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
