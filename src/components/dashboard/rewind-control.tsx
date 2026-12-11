"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  friendlyError,
  isUnauthorized,
  postJson,
} from "@/components/api";
import type { RollbackResponse } from "@/components/api-types";
import { Button } from "@/components/button";

/**
 * Account-wide "rewind" for missed reviews. Lives on the dashboard next to
 * Adjust setup because it affects every pile, not one schedule.
 */
export function RewindControl() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [daysBack, setDaysBack] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (toast === null) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!open) return;

    dialogRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  async function rewind() {
    if (isSaving) return;

    setIsSaving(true);
    setError(null);

    try {
      const result = await postJson<RollbackResponse>("/api/rollback", {
        daysBack,
      });
      setOpen(false);
      setToast(
        `Rewound ${result.shifted} review${result.shifted === 1 ? "" : "s"}.`,
      );
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }
      setError(friendlyError(caughtError));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <Button
        variant="secondary"
        className="min-h-9 px-3 py-1 text-xs"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Rewind up to 10 days
      </Button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-plum/45 px-4 backdrop-blur-[2px]"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="rewind-title"
            tabIndex={-1}
            className="relative w-full max-w-sm -rotate-[0.35deg] rounded-[22px_16px_24px_14px] border-2 border-plum bg-butter p-5 shadow-[6px_7px_0_var(--plum)] sm:p-6"
          >
            <span aria-hidden="true" className="absolute -top-3 left-10 h-6 w-20 rotate-2 border-x border-plum/10 bg-cream/85" />
            <p
              id="rewind-title"
              className="font-display text-2xl font-normal text-plum"
            >
              Rewind your account
            </p>
            <p className="mt-2 text-sm font-semibold leading-6 text-plum-soft">
              Reviews you missed will be spread across the next days.
            </p>
            <p className="mt-1 text-xs font-bold text-plum-soft">
              This affects every pile. XP and history stay as they are.
            </p>

            <div className="mt-5 flex items-center justify-between gap-4 rounded-[13px_16px_12px_15px] border-2 border-plum/25 bg-cream/65 px-3 py-2.5">
              <div>
                <p className="text-sm font-extrabold text-plum">Days back</p>
                <p className="font-display text-2xl leading-tight text-plum">
                  {daysBack} {daysBack === 1 ? "day" : "days"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  className="min-h-11 size-11 p-0 text-lg"
                  aria-label="Decrease days back"
                  disabled={daysBack <= 1}
                  onClick={() => setDaysBack((value) => Math.max(1, value - 1))}
                >
                  <span aria-hidden="true">−</span>
                </Button>
                <Button
                  variant="secondary"
                  className="min-h-11 size-11 p-0 text-lg"
                  aria-label="Increase days back"
                  disabled={daysBack >= 10}
                  onClick={() =>
                    setDaysBack((value) => Math.min(10, value + 1))
                  }
                >
                  <span aria-hidden="true">+</span>
                </Button>
              </div>
            </div>

            {error ? (
              <p
                role="alert"
                className="mt-4 rounded-xl border-2 border-danger bg-danger-soft px-3 py-2 text-xs font-bold leading-5 text-danger"
              >
                {error}
              </p>
            ) : null}

            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <Button
                variant="ghost"
                className="min-h-10 px-3 py-1.5 text-xs"
                onClick={() => setOpen(false)}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button
                variant="accent"
                className="min-h-10 px-4 py-1.5 text-xs"
                onClick={() => void rewind()}
                disabled={isSaving}
              >
                {isSaving ? "Rewinding…" : "Rewind reviews"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div
          role="status"
          className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-[60] w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rotate-[-0.6deg] rounded-[13px_16px_12px_15px] border-2 border-plum bg-plum px-4 py-2 text-center text-sm font-extrabold text-cream shadow-[4px_5px_0_var(--tangerine)] sm:bottom-5"
        >
          {toast}
        </div>
      ) : null}
    </>
  );
}
