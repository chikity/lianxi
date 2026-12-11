"use client";

import { useEffect, useRef, useState } from "react";
import type { CharacterStrokeData } from "@/components/api-types";
import { Button, Spinner } from "@/components/button";

interface HandwritingAnswerProps {
  prompt: string;
  pinyin?: string;
  strokeData: CharacterStrokeData;
  isSubmitting: boolean;
  onComplete: (answer: string) => void;
}

export function HandwritingAnswer({
  prompt,
  pinyin,
  strokeData,
  isSubmitting,
  onComplete,
}: HandwritingAnswerProps) {
  const targetRef = useRef<HTMLDivElement>(null);
  const onCompleteRef = useRef(onComplete);
  const submittedRef = useRef(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    let cancelled = false;
    let writer: import("hanzi-writer").default | undefined;
    const target = targetRef.current;

    if (!target) return;

    submittedRef.current = false;
    setStatus("loading");

    async function createWritingPad() {
      try {
        const { default: HanziWriter } = await import("hanzi-writer");
        if (cancelled || !target) return;

        target.replaceChildren();
        const themeStyles = getComputedStyle(document.documentElement);
        const strokeColor =
          themeStyles.getPropertyValue("--hw-stroke").trim() || "#43243f";
        const outlineColor =
          themeStyles.getPropertyValue("--hw-outline").trim() || "#d8cdbb";
        const highlightColor =
          themeStyles.getPropertyValue("--tangerine").trim() || "#e76543";

        writer = HanziWriter.create(target, strokeData.char, {
          width: 300,
          height: 300,
          padding: 14,
          showOutline: true,
          showCharacter: false,
          strokeColor,
          outlineColor,
          drawingColor: strokeColor,
          drawingWidth: 6,
          highlightColor,
          charDataLoader: (_char, onLoad) => {
            onLoad({
              strokes: strokeData.strokes,
              medians: strokeData.medians,
            });
          },
        });

        writer.quiz({
          leniency: 1,
          showHintAfterMisses: 3,
          highlightOnComplete: true,
          onComplete: ({ totalMistakes }) => {
            if (cancelled || submittedRef.current) return;
            submittedRef.current = true;
            onCompleteRef.current(JSON.stringify({ mistakes: totalMistakes }));
          },
        });

        if (!cancelled) setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    }

    void createWritingPad();

    return () => {
      cancelled = true;
      writer?.cancelQuiz();
      target.replaceChildren();
    };
  }, [attempt, strokeData]);

  return (
    <div className="pt-2">
      <div className="text-center">
        <h2 id="question-prompt" className="font-display text-[1.75rem] font-normal leading-tight text-plum">
          {prompt}
        </h2>
        {pinyin ? (
          <p className="mt-3 text-sm font-semibold text-plum-soft">
            <span className="mr-2 text-[10px] font-extrabold uppercase tracking-wide">Pinyin hint</span>
            <span lang="zh-Latn-pinyin" className="font-display text-xl text-plum">{pinyin}</span>
          </p>
        ) : null}
      </div>

      <div
        role="group"
        aria-label="Handwriting practice area"
        aria-describedby="writing-pad-help"
        aria-busy={status === "loading" || isSubmitting}
        className={`relative mx-auto mt-6 aspect-square w-full max-w-[310px] overflow-hidden rounded-[18px_14px_20px_13px] border-2 border-plum bg-cream-light shadow-[4px_5px_0_var(--plum)] ${
          isSubmitting ? "pointer-events-none opacity-70" : ""
        }`}
        style={{
          backgroundImage: "radial-gradient(circle, rgba(67,36,63,0.17) 1px, transparent 1.2px)",
          backgroundSize: "18px 18px",
        }}
      >
        <div
          ref={targetRef}
          className="relative z-[1] aspect-square w-full touch-none [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
        />

        {status === "loading" ? (
          <div role="status" className="absolute inset-0 z-[2] flex flex-col items-center justify-center bg-cream-light/85 text-plum">
            <Spinner className="size-5" />
            <span className="mt-3 text-sm font-bold">Loading writing pad…</span>
          </div>
        ) : null}

        {status === "error" ? (
          <div role="alert" className="absolute inset-0 z-[2] flex flex-col items-center justify-center bg-cream-light/95 p-6 text-center">
            <p className="font-display text-2xl text-plum">Couldn’t load the writing pad.</p>
            <p className="mt-2 text-xs font-semibold leading-5 text-plum-soft">No answer has been sent.</p>
            <Button variant="secondary" className="mt-4" onClick={() => setAttempt((current) => current + 1)}>
              Try the pad again
            </Button>
          </div>
        ) : null}
      </div>

      {/* Stroke-order strip: cumulative mini-cells, cell i shows strokes 1..i
          with stroke i full-opacity — the same teaching pattern as the
          worksheets' print view, so the pad teaches the order it tests. */}
      <div
        role="img"
        aria-label={`Stroke order for ${strokeData.char}: ${strokeData.strokes.length} strokes`}
        className="mx-auto mt-5 flex max-w-[310px] flex-wrap items-center justify-center gap-1.5"
      >
        {strokeData.strokes.map((path, index) => (
          <svg
            key={index}
            viewBox="0 0 1024 1024"
            className="size-9 rounded-md border-2 border-plum/70 bg-butter-light"
            aria-hidden="true"
          >
            {/* Stroke data is Y-up (glyph origin bottom-left); SVG is Y-down. */}
            <g transform="translate(0, 1024) scale(1, -1)">
              {strokeData.strokes.slice(0, index + 1).map((priorPath, priorIndex) => (
                <path
                  key={priorIndex}
                  d={priorPath}
                  className={priorIndex === index ? "fill-plum" : "fill-plum/25"}
                />
              ))}
            </g>
          </svg>
        ))}
      </div>

      <p id="writing-pad-help" className="mt-4 text-center text-xs font-semibold leading-5 text-plum-soft">
        Draw the strokes in order with a finger, mouse, or stylus.
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] font-bold text-plum-soft">
        <span>Faint guide showing</span>
        <span aria-hidden="true">·</span>
        <span>Stroke hints after 3 misses</span>
      </div>
    </div>
  );
}
