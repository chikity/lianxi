"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  friendlyError,
  isUnauthorized,
  postJson,
} from "@/components/api";
import type {
  AnalyzerResponse,
  AnalyzerSegment,
  CreateAnalyzerScheduleResponse,
} from "@/components/api-types";
import { Button, Spinner, buttonStyles } from "@/components/button";

const MAX_CHARS = 25_000;

function isKnown(mastery: number | null): boolean {
  return mastery !== null && mastery >= 1;
}

function segmentLabel(segment: AnalyzerSegment): string {
  if (isKnown(segment.mastery)) return `Lv ${segment.mastery}`;
  return segment.pinyin || segment.gloss || "unknown";
}

export function AnalyzerExperience() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [result, setResult] = useState<AnalyzerResponse | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [createdName, setCreatedName] = useState<string | null>(null);

  const charCount = Array.from(text).length;
  const overLimit = charCount > MAX_CHARS;
  const canAnalyze = text.trim().length > 0 && !overLimit && status !== "loading";

  const unknownWords = result
    ? [
        ...new Map(
          result.segments
            .filter(
              (segment) =>
                segment.kind === "word" &&
                segment.termId !== null &&
                !isKnown(segment.mastery),
            )
            .map((segment) => [segment.termId as number, segment]),
        ).values(),
      ]
    : [];

  async function analyze() {
    if (!canAnalyze) return;
    setStatus("loading");
    setError(null);
    setCreatedName(null);

    try {
      const analysis = await postJson<AnalyzerResponse>("/api/analyzer", {
        text,
      });
      setResult(analysis);
      setStatus("ready");
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }
      setError(friendlyError(caughtError));
      setStatus("error");
    }
  }

  async function studyUnknownWords() {
    if (unknownWords.length === 0 || isCreating) return;
    setIsCreating(true);
    setError(null);

    try {
      const created = await postJson<CreateAnalyzerScheduleResponse>(
        "/api/analyzer/schedule",
        {
          termIds: unknownWords.map((segment) => segment.termId as number),
        },
      );
      setCreatedName(created.name);
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }
      setError(friendlyError(caughtError));
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <header className="relative max-w-xl">
        <p className="font-note text-xs font-semibold text-plum">
          THE STUDY CLUB READING DESK
        </p>
        <h1 className="mt-2 font-display text-[2.75rem] font-normal leading-[1.05] tracking-tight text-plum sm:text-5xl">
          See what sticks in real text.
        </h1>
        <p className="mt-4 text-sm font-semibold leading-6 text-plum-soft">
          Paste a passage. We’ll mark the words you know and pull out the ones
          worth studying. Simplified characters in this first pass.
        </p>
      </header>

      <section
        aria-label="Text to analyze"
        className="mt-8 rounded-[20px_15px_23px_14px] border-2 border-plum bg-cream p-5 shadow-[5px_6px_0_var(--plum)] sm:p-6"
      >
        <label htmlFor="analyzer-text" className="block text-sm font-extrabold text-plum">
          Chinese text
        </label>
        <textarea
          id="analyzer-text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={6}
          placeholder="Paste Chinese text here — 我是美国人。"
          className="mt-2 w-full rounded-[13px_16px_12px_15px] border-2 border-plum bg-cream-light px-4 py-3 font-hanzi text-lg leading-8 text-plum placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-plum-soft/75 focus:bg-[var(--input-focus)]"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p
            className={`text-xs font-bold ${
              overLimit ? "text-danger" : "text-plum-soft"
            }`}
          >
            {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
          </p>
          <Button
            variant="accent"
            onClick={() => void analyze()}
            disabled={!canAnalyze}
          >
            {status === "loading" ? <Spinner /> : null}
            {status === "loading" ? "Reading…" : "Analyze"}
          </Button>
        </div>
      </section>

      {error ? (
        <p
          role="alert"
          className="mt-5 rounded-[12px_15px_11px_14px] border-2 border-danger bg-danger-soft px-4 py-3 text-sm font-bold leading-6 text-danger"
        >
          {error}
        </p>
      ) : null}

      {status === "idle" ? (
        <p className="mt-8 text-center text-sm font-semibold text-plum-soft">
          Nothing to mark yet — paste something above.
        </p>
      ) : null}

      {result ? (
        <div className="mt-8 space-y-6">
          <section
            aria-label="Analyzer summary"
            className="rounded-[18px_24px_16px_22px] border-2 border-plum bg-pistachio p-5 shadow-[4px_5px_0_var(--plum)] sm:p-6"
          >
            <p className="font-note text-[10px] font-semibold text-plum">
              WHAT THIS PASSAGE KNOWS
            </p>
            <h2 className="mt-1 font-display text-3xl font-normal leading-tight text-plum">
              You know ~{result.stats.knownPercent}% of this text ·{" "}
              {result.stats.uniqueUnknown} unknown{" "}
              {result.stats.uniqueUnknown === 1 ? "word" : "words"}
            </h2>
            <p className="mt-2 text-xs font-bold text-plum-soft">
              {result.stats.chars.toLocaleString()} characters ·{" "}
              {result.stats.words} dictionary {result.stats.words === 1 ? "word" : "words"}
            </p>

            {result.stats.byLevel.length > 0 ? (
              <div className="mt-5">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-plum-soft">
                  HSK distribution
                </p>
                <div className="mt-2 grid gap-2">
                  {result.stats.byLevel.map((level) => {
                    const percent =
                      level.total > 0
                        ? Math.round((level.known / level.total) * 100)
                        : 0;
                    return (
                      <div key={level.level} className="flex items-center gap-3">
                        <span className="w-14 shrink-0 text-xs font-extrabold text-plum">
                          HSK {level.level}
                        </span>
                        <span className="h-2.5 flex-1 overflow-hidden rounded-full border border-plum bg-cream">
                          <span
                            className="block h-full rounded-full bg-tangerine"
                            style={{ width: `${percent}%` }}
                          />
                        </span>
                        <span className="w-16 shrink-0 text-right text-[11px] font-bold text-plum-soft">
                          {level.known}/{level.total}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </section>

          <section
            aria-label="Segmented passage"
            className="rounded-[17px_25px_15px_22px] border-2 border-plum bg-cream p-5 shadow-[5px_6px_0_var(--plum)] sm:p-6"
          >
            <div className="flex flex-wrap items-start gap-1.5">
              {result.segments.map((segment, index) => {
                const known = isKnown(segment.mastery);
                return (
                  <span
                    key={`${segment.text}-${index}`}
                    data-segment={segment.text}
                    data-kind={segment.kind}
                    data-known={known ? "true" : "false"}
                    title={[segment.pinyin, segment.gloss].filter(Boolean).join(" · ")}
                    className={`inline-flex flex-col items-center rounded-[7px] px-1.5 py-1 ${
                      known
                        ? "bg-cream-light text-plum-soft/85"
                        : "border-2 border-tangerine bg-butter-light text-plum"
                    }`}
                  >
                    <span className="font-hanzi text-2xl font-medium leading-8">
                      {segment.text}
                    </span>
                    <span
                      className={`max-w-28 truncate text-[9px] font-bold leading-3 ${
                        known ? "text-plum-soft" : "text-tangerine"
                      }`}
                    >
                      {segmentLabel(segment)}
                    </span>
                  </span>
                );
              })}
            </div>
          </section>

          <section aria-label="Study the unknown words" className="text-center">
            {unknownWords.length > 0 ? (
              <Button
                variant="primary"
                onClick={() => void studyUnknownWords()}
                disabled={isCreating}
                className="w-full"
              >
                {isCreating ? <Spinner /> : null}
                {isCreating
                  ? "Building your pile…"
                  : `Study the ${unknownWords.length} unknown ${
                      unknownWords.length === 1 ? "word" : "words"
                    }`}
              </Button>
            ) : (
              <p className="text-sm font-semibold text-plum-soft">
                No unknown dictionary words to add — this passage is already
                yours.
              </p>
            )}

            {createdName ? (
              <div
                role="status"
                aria-live="polite"
                className="mt-4 rounded-[13px_16px_12px_15px] border-2 border-plum bg-pistachio px-4 py-3 text-sm font-bold text-plum shadow-[3px_4px_0_var(--plum)]"
              >
                “{createdName}” is on your desk.{" "}
                <Link href="/dashboard" className={buttonStyles("ghost", "min-h-0 px-1 py-0 underline")}>
                  Open the dashboard
                </Link>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </main>
  );
}
