"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { friendlyError, getJson, isUnauthorized, postJson } from "@/components/api";
import type {
  BulkMasteryResponse,
  HanziTermResponse,
  WordTermResponse,
} from "@/components/api-types";
import { Button, Spinner, type ButtonVariant } from "@/components/button";
import { useScriptPreference } from "@/components/script-preference";
import { TermContent } from "@/components/term-sheet/term-content";
import type { LoadedTerm, TermReference } from "@/components/term-sheet/types";
import { SaveToPadButton } from "@/components/studypad/save-to-pad-button";

const adjustments: { label: string; level: number; variant: ButtonVariant }[] = [
  { label: "A bit", level: 2, variant: "secondary" },
  { label: "Well", level: 6, variant: "accent" },
  { label: "Very well", level: 9, variant: "primary" },
];

interface TermSheetProps {
  term: TermReference | null;
  onClose: () => void;
}

export function TermSheet({ term, onClose }: TermSheetProps) {
  const router = useRouter();
  const { preferTraditional } = useScriptPreference();
  const [loadedTerm, setLoadedTerm] = useState<LoadedTerm | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const requestVersion = useRef(0);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const loadDetails = useCallback(async (quiet = false): Promise<boolean> => {
    if (!term) return false;

    const version = ++requestVersion.current;
    if (!quiet) {
      setLoadedTerm(null);
      setStatus("loading");
    }
    setError(null);

    try {
      if (term.type === "word") {
        const details = await getJson<WordTermResponse>(`/api/terms/word/${term.id}`);
        if (version !== requestVersion.current) return false;
        setLoadedTerm({ type: "word", details });
      } else {
        const details = await getJson<HanziTermResponse>(`/api/terms/hanzi/${term.id}`);
        if (version !== requestVersion.current) return false;
        setLoadedTerm({ type: "hanzi", details });
      }

      setStatus("ready");
      return true;
    } catch (caughtError) {
      if (version !== requestVersion.current) return false;

      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return false;
      }

      setError(friendlyError(caughtError));
      setStatus("error");
      return false;
    }
  }, [router, term]);

  useEffect(() => {
    if (!term) {
      setLoadedTerm(null);
      setStatus("idle");
      return;
    }

    setConfirmation(null);
    setActionError(null);
    void loadDetails();

    return () => {
      requestVersion.current += 1;
    };
  }, [loadDetails, term]);

  useEffect(() => {
    if (!term) return;

    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sheetRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCloseRef.current();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [term]);

  async function adjustMastery(label: string, level: number) {
    if (!term || adjusting !== null) return;

    setAdjusting(level);
    setActionError(null);
    setConfirmation(null);

    try {
      const result = await postJson<BulkMasteryResponse>("/api/mastery/bulk", {
        termIds: [term.id],
        level,
        termType: term.type,
      });

      const refreshed = await loadDetails(true);
      if (!refreshed) return;

      setConfirmation(
        result.marked > 0
          ? `${label} · Lv ${level}, stamped.`
          : "That mastery mark was already there.",
      );
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }

      setActionError(friendlyError(caughtError));
    } finally {
      setAdjusting(null);
    }
  }

  if (!term) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-plum/45 backdrop-blur-[2px]"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="term-sheet-title"
        tabIndex={-1}
        className="ml-auto h-full w-full max-w-md overflow-y-auto border-l-2 border-plum bg-butter shadow-[-7px_0_0_rgba(67,36,63,0.18)]"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b-2 border-plum bg-butter/95 px-4 py-3 backdrop-blur-md">
          <p id="term-sheet-title" className="font-display text-2xl font-normal text-plum">
            {term.type === "word" ? "Word details" : "Character details"}
          </p>
          <Button variant="secondary" className="min-h-10 px-3 py-1.5" onClick={onClose} aria-label="Close details">
            <span aria-hidden="true" className="text-xl leading-none">×</span>
            Close
          </Button>
        </div>

        <div className="px-4 py-6 sm:px-6">
          {status === "loading" || status === "idle" ? (
            <div role="status" className="flex min-h-72 flex-col items-center justify-center text-center">
              <span className="flex size-14 -rotate-6 items-center justify-center rounded-[48%_42%_46%_43%] border-2 border-plum bg-pistachio shadow-[3px_4px_0_var(--plum)]">
                <Spinner className="size-5" />
              </span>
              <p className="mt-5 font-display text-2xl text-plum">Finding this page…</p>
            </div>
          ) : null}

          {status === "error" ? (
            <div role="alert" className="rounded-[16px] border-2 border-danger bg-danger-soft p-5 text-center shadow-[4px_5px_0_var(--plum)]">
              <p className="text-sm font-bold leading-6 text-danger">{error}</p>
              <Button variant="secondary" className="mt-4" onClick={() => void loadDetails()}>
                Try this page again
              </Button>
            </div>
          ) : null}

          {status === "ready" && loadedTerm ? (
            <>
              <TermContent term={loadedTerm} preferTraditional={preferTraditional} />

              <section aria-labelledby="adjust-mastery-title" className="mt-6 rounded-[16px_20px_15px_18px] border-2 border-plum bg-lilac p-5 shadow-[4px_5px_0_var(--plum)]">
                <p className="font-note text-[10px] font-semibold text-plum">YOUR CALL, NO JUDGEMENT</p>
                <h2 id="adjust-mastery-title" className="mt-1 font-display text-2xl font-normal text-plum">
                  How well do you know it?
                </h2>
                <p className="mt-2 text-xs font-semibold leading-5 text-plum-soft">
                  Choose the familiarity that feels honest.
                </p>
                <div className="mt-4 flex gap-2">
                  {adjustments.map((adjustment) => (
                    <Button
                      key={adjustment.level}
                      variant={adjustment.variant}
                      disabled={adjusting !== null}
                      onClick={() => void adjustMastery(adjustment.label, adjustment.level)}
                      className="min-h-14 flex-1 flex-col gap-0 px-1 py-2 text-xs"
                    >
                      {adjusting === adjustment.level ? <Spinner /> : null}
                      <span>{adjustment.label}</span>
                      <span className="text-[9px] font-bold opacity-75">Lv {adjustment.level}</span>
                    </Button>
                  ))}
                </div>

                <div className="mt-3">
                  <SaveToPadButton termType={term.type} termId={term.id} />
                </div>

                {actionError ? (
                  <p role="alert" className="mt-4 rounded-xl border-2 border-danger bg-danger-soft px-3 py-2 text-xs font-bold leading-5 text-danger">
                    {actionError}
                  </p>
                ) : null}
                {confirmation ? (
                  <p role="status" aria-live="polite" className="mt-4 inline-block -rotate-2 rounded-[7px] border-2 border-plum bg-pistachio px-3 py-1.5 text-xs font-extrabold text-plum shadow-[2px_2px_0_var(--plum)]">
                    ✓ {confirmation}
                  </p>
                ) : null}
              </section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
