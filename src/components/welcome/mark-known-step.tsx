"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { normalizeTypedPinyin } from "@/lib/srs/pinyin";
import { friendlyError, getJson, isUnauthorized, postJson } from "@/components/api";
import type {
  BulkMasteryResponse,
  ScheduleTerm,
  ScheduleTermsResponse,
  SchedulesResponse,
} from "@/components/api-types";
import { Button, Spinner } from "@/components/button";
import { TonePinyin } from "@/components/study/tone-pinyin";

function tonesFromMarked(pinyinMarked: string): number[] {
  return normalizeTypedPinyin(pinyinMarked).map((part) => part.tone ?? 0);
}

interface MarkKnownStepProps {
  knownIds: ReadonlySet<number>;
  onToggle: (id: number) => void;
  onBack: () => void;
  onComplete: () => void;
}

type LoadStatus = "loading" | "ready" | "empty" | "error";

export function MarkKnownStep({
  knownIds,
  onToggle,
  onBack,
  onComplete,
}: MarkKnownStepProps) {
  const router = useRouter();
  const [scheduleId, setScheduleId] = useState<number | null>(null);
  const [terms, setTerms] = useState<ScheduleTerm[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(40);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isMarking, setIsMarking] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const scheduleRequested = useRef(false);
  const pageRequested = useRef<string | null>(null);

  const loadSchedule = useCallback(async () => {
    setStatus("loading");
    setError(null);

    try {
      const result = await getJson<SchedulesResponse>("/api/schedules");
      const wordsSchedule = result.schedules.find(
        (schedule) => schedule.termType === "word",
      );

      if (!wordsSchedule) {
        setStatus("empty");
        return;
      }

      setScheduleId(wordsSchedule.id);
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }

      setError(friendlyError(caughtError));
      setStatus("error");
    }
  }, [router]);

  const loadTerms = useCallback(async () => {
    if (scheduleId === null) return;

    setStatus("loading");
    setError(null);
    setTerms([]);

    const query = new URLSearchParams({
      scheduleId: String(scheduleId),
      page: String(page),
      pageSize: "40",
    });

    try {
      const result = await getJson<ScheduleTermsResponse>(
        `/api/schedule-terms?${query.toString()}`,
      );

      setTerms(result.terms);
      setTotal(result.total);
      setPageSize(result.pageSize);
      setStatus(result.terms.length === 0 ? "empty" : "ready");
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }

      setError(friendlyError(caughtError));
      setStatus("error");
    }
  }, [page, router, scheduleId]);

  useEffect(() => {
    if (scheduleRequested.current) return;
    scheduleRequested.current = true;
    void loadSchedule();
  }, [loadSchedule]);

  useEffect(() => {
    if (scheduleId === null) return;

    const requestKey = `${scheduleId}:${page}`;
    if (pageRequested.current === requestKey) return;
    pageRequested.current = requestKey;
    void loadTerms();
  }, [loadTerms, page, scheduleId]);

  useEffect(() => {
    if (success === null) return;
    const timer = window.setTimeout(onComplete, 1000);
    return () => window.clearTimeout(timer);
  }, [onComplete, success]);

  const isBusy = status === "loading" || isMarking || success !== null;
  const canGoOlder = page > 1 && !isBusy;
  const canGoNewer = page * pageSize < total && !isBusy;

  async function markKnown() {
    if (knownIds.size === 0 || isMarking || success !== null) return;

    setIsMarking(true);
    setActionError(null);

    try {
      const result = await postJson<BulkMasteryResponse>("/api/mastery/bulk", {
        termIds: Array.from(knownIds),
        level: 6,
      });

      setSuccess(
        result.skipped > 0
          ? `${result.marked} added · ${result.skipped} already marked. Your stack is taking shape.`
          : `${result.marked} words tucked into your known stack.`,
      );
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }

      setActionError(friendlyError(caughtError));
    } finally {
      setIsMarking(false);
    }
  }

  return (
    <section aria-labelledby="known-title" className="animate-rise-in" aria-busy={isBusy}>
      <p className="font-note text-xs font-semibold text-plum">A LITTLE PLACEMENT, NO EXAM</p>
      <h2 id="known-title" className="mt-2 font-display text-4xl font-normal leading-tight text-plum">
        Which words already feel familiar?
      </h2>
      <p className="mt-3 text-sm font-semibold leading-6 text-plum-soft">
        Tap anything you know. You can change your mind before marking the stack.
      </p>

      <div className="mt-5 flex items-center justify-between gap-4">
        <p aria-live="polite" className="text-sm font-extrabold text-plum">
          {knownIds.size} marked
        </p>
        <button
          type="button"
          onClick={onComplete}
          disabled={isMarking || success !== null}
          className="rounded-md text-xs font-extrabold text-plum underline decoration-tangerine decoration-2 underline-offset-4 disabled:opacity-50"
        >
          Skip — none of these
        </button>
      </div>

      {status === "loading" ? (
        <div className="mt-6" role="status">
          <div className="grid grid-cols-2 gap-3 min-[420px]:grid-cols-3 sm:grid-cols-4 motion-safe:animate-pulse" aria-hidden="true">
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="h-28 rounded-[14px] border-2 border-plum/25 bg-cream/60" />
            ))}
          </div>
          <p className="mt-4 flex items-center justify-center gap-2 text-sm font-bold text-plum">
            <Spinner /> Finding your first word pages…
          </p>
        </div>
      ) : null}

      {status === "error" ? (
        <div role="alert" className="mt-6 rounded-[16px] border-2 border-danger bg-danger-soft p-5 text-center">
          <p className="text-sm font-bold leading-6 text-danger">{error}</p>
          <Button
            variant="secondary"
            className="mt-4"
            onClick={() => void (scheduleId === null ? loadSchedule() : loadTerms())}
          >
            Try this page again
          </Button>
        </div>
      ) : null}

      {status === "empty" ? (
        <div className="mt-6 rounded-[16px_20px_15px_18px] border-2 border-dashed border-plum bg-cream p-6 text-center shadow-[3px_4px_0_var(--plum)]">
          <p className="font-display text-2xl text-plum">This page is still blank.</p>
          <p className="mt-2 text-sm font-semibold leading-6 text-plum-soft">
            We couldn’t find words to browse here. You can continue—we’ll learn your level as you practice.
          </p>
          <Button variant="secondary" className="mt-5" onClick={onComplete}>
            Continue to your pace
          </Button>
        </div>
      ) : null}

      {status === "ready" ? (
        <div className="mt-6 grid grid-cols-2 gap-3 min-[420px]:grid-cols-3 sm:grid-cols-4">
          {terms.map((term) => {
            const selected = knownIds.has(term.id);
            return (
              <button
                key={term.id}
                type="button"
                aria-pressed={selected}
                aria-label={`${selected ? "Unmark" : "Mark"} ${term.simplified} as known`}
                onClick={() => onToggle(term.id)}
                disabled={isMarking || success !== null}
                className={`relative min-h-28 rounded-[14px_11px_16px_10px] border-2 border-plum bg-cream p-3 text-center shadow-[2px_3px_0_var(--plum)] transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-65 ${
                  selected ? "-rotate-1 ring-2 ring-tangerine ring-offset-2 ring-offset-butter" : ""
                }`}
              >
                {selected ? (
                  <span aria-hidden="true" className="absolute right-1.5 top-1 flex size-5 items-center justify-center rounded-full border border-plum bg-pistachio text-xs font-extrabold">✓</span>
                ) : null}
                <span lang="zh-CN" className="block font-hanzi text-2xl font-medium text-plum">
                  {term.simplified}
                </span>
                <span className="mt-2 block font-display text-base leading-5">
                  <TonePinyin
                    pinyinMarked={term.pinyinMarked}
                    tones={tonesFromMarked(term.pinyinMarked)}
                  />
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {scheduleId !== null && status !== "error" ? (
        <div className="mt-7 flex items-center justify-between gap-3">
          <Button variant="secondary" className="min-h-10 px-3 text-xs" disabled={!canGoOlder} onClick={() => setPage((current) => current - 1)}>
            <span aria-hidden="true">←</span> Older
          </Button>
          <span className="text-xs font-extrabold text-plum-soft">Page {page}</span>
          <Button variant="secondary" className="min-h-10 px-3 text-xs" disabled={!canGoNewer} onClick={() => setPage((current) => current + 1)}>
            Newer <span aria-hidden="true">→</span>
          </Button>
        </div>
      ) : null}

      {actionError ? (
        <p role="alert" className="mt-5 rounded-xl border-2 border-danger bg-danger-soft px-4 py-3 text-sm font-bold leading-6 text-danger">
          {actionError}
        </p>
      ) : null}

      {success ? (
        <p role="status" aria-live="polite" className="mt-5 -rotate-1 rounded-[12px] border-2 border-plum bg-pistachio px-4 py-3 text-sm font-extrabold text-plum shadow-[3px_3px_0_var(--plum)]">
          ✓ {success} Moving to your pace…
        </p>
      ) : null}

      <div className="mt-8 flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={onBack} disabled={isMarking || success !== null}>
          <span aria-hidden="true">←</span> Back
        </Button>
        <Button variant="accent" onClick={() => void markKnown()} disabled={knownIds.size === 0 || isBusy}>
          {isMarking ? <Spinner /> : null}
          {isMarking ? "Marking…" : `Mark ${knownIds.size} as known`}
        </Button>
      </div>
    </section>
  );
}
