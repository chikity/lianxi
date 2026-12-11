"use client";

import { useEffect, useRef, useState } from "react";
import type { CharacterStrokeData } from "@/components/api-types";
import { Button, Spinner } from "@/components/button";

/**
 * Supplementary, ungraded handwriting practice for a character sheet.
 *
 * Deliberately separate from the dormant graded `write` vector: nothing here
 * submits an answer, touches mastery, or joins a quiz session. The learner
 * opens it, tries the strokes, and closes the sheet when done.
 */
export function HandwritingPractice({
  strokeData,
}: {
  strokeData: CharacterStrokeData;
}) {
  const targetRef = useRef<HTMLDivElement>(null);
  const writerRef = useRef<import("hanzi-writer").default | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const target = targetRef.current;

    if (!target) return;
    setStatus("loading");

    async function createPracticePad() {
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

        const writer = HanziWriter.create(target, strokeData.char, {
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

        // Ungraded: stroke hints and highlight feedback only. No onComplete,
        // no submission, no mastery.
        writer.quiz({
          leniency: 1,
          showHintAfterMisses: 3,
          highlightOnComplete: true,
        });

        writerRef.current = writer;
        if (!cancelled) setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    }

    void createPracticePad();

    return () => {
      cancelled = true;
      writerRef.current?.cancelQuiz();
      writerRef.current = null;
      target.replaceChildren();
    };
  }, [attempt, strokeData]);

  return (
    <div>
      <div
        role="group"
        aria-label="Handwriting practice area"
        aria-busy={status === "loading"}
        className="relative mx-auto mt-3 aspect-square w-full max-w-[310px] overflow-hidden rounded-[18px_14px_20px_13px] border-2 border-plum bg-cream-light shadow-[4px_5px_0_var(--plum)]"
        style={{
          backgroundImage:
            "radial-gradient(circle, rgba(67,36,63,0.17) 1px, transparent 1.2px)",
          backgroundSize: "18px 18px",
        }}
      >
        <div
          ref={targetRef}
          className="relative z-[1] aspect-square w-full touch-none [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
        />

        {status === "loading" ? (
          <div
            role="status"
            className="absolute inset-0 z-[2] flex flex-col items-center justify-center bg-cream-light/85 text-plum"
          >
            <Spinner className="size-5" />
            <span className="mt-3 text-sm font-bold">Loading writing pad…</span>
          </div>
        ) : null}

        {status === "error" ? (
          <div
            role="alert"
            className="absolute inset-0 z-[2] flex flex-col items-center justify-center bg-cream-light/95 p-6 text-center"
          >
            <p className="font-display text-2xl text-plum">
              Couldn’t load the writing pad.
            </p>
            <Button
              variant="secondary"
              className="mt-4"
              onClick={() => setAttempt((current) => current + 1)}
            >
              Try the pad again
            </Button>
          </div>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
        <Button
          variant="secondary"
          className="min-h-9 px-3 py-1 text-xs"
          disabled={status !== "ready"}
          onClick={() => writerRef.current?.animateCharacter()}
        >
          Show stroke order
        </Button>
        <span className="text-xs font-semibold text-plum-soft">
          Ungraded practice — just for you.
        </span>
      </div>

      <StrokeOrderStrip strokeData={strokeData} />
    </div>
  );
}

/** Cumulative stroke-order strip (cell i shows strokes 1..i). */
export function StrokeOrderStrip({
  strokeData,
}: {
  strokeData: CharacterStrokeData;
}) {
  return (
    <div
      role="img"
      aria-label={`Stroke order for ${strokeData.char}: ${strokeData.strokes.length} strokes`}
      className="mx-auto mt-4 flex max-w-[310px] flex-wrap items-center justify-center gap-1.5"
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
            {strokeData.strokes
              .slice(0, index + 1)
              .map((priorPath, priorIndex) => (
                <path
                  key={priorIndex}
                  d={priorPath}
                  className={
                    priorIndex === index ? "fill-plum" : "fill-plum/25"
                  }
                />
              ))}
          </g>
        </svg>
      ))}
    </div>
  );
}

/** Quiet disclosure mounted under a character sheet's meanings. */
export function HandwritingPracticeDisclosure({
  char,
  strokeData,
}: {
  char: string;
  strokeData: CharacterStrokeData | null;
}) {
  const [open, setOpen] = useState(false);

  if (!strokeData) return null;

  return (
    <section className="mt-6">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex items-center gap-2 rounded-md border-b-2 border-dotted border-plum/35 pb-0.5 text-sm font-extrabold text-plum transition-colors hover:border-tangerine"
      >
        {open ? "Hide writing practice" : "Practice writing"}
        <span aria-hidden="true" className="text-tangerine">
          {open ? "−" : "✎"}
        </span>
      </button>
      {open ? (
        <div className="mt-3">
          <HandwritingPractice
            strokeData={{ ...strokeData, char: strokeData.char || char }}
          />
        </div>
      ) : null}
    </section>
  );
}
