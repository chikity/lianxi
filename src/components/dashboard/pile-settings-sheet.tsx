"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  friendlyError,
  isUnauthorized,
  patchJson,
} from "@/components/api";
import type {
  NewTermOrder,
  Pace,
  PileSettingsFields,
  PileSettingsResponse,
  Schedule,
} from "@/components/api-types";
import { Button } from "@/components/button";

const ORDER_OPTIONS: { value: NewTermOrder; label: string }[] = [
  { value: "list", label: "List" },
  { value: "random", label: "Random" },
  { value: "reverse", label: "Newest first" },
];

const PACE_OPTIONS: { value: Pace; label: string }[] = [
  { value: "relaxed", label: "Relaxed" },
  { value: "normal", label: "Normal" },
  { value: "review_only", label: "Review only" },
];

function fieldsOf(schedule: Schedule): PileSettingsFields {
  return {
    quizSize: schedule.quizSize,
    newPerQuiz: schedule.newPerQuiz,
    maxNewPerDay: schedule.maxNewPerDay,
    newTermOrder: schedule.newTermOrder,
    mixInMax: schedule.mixInMax,
    pace: schedule.pace,
    reviewsFirst: schedule.reviewsFirst,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function Stepper({
  label,
  value,
  min,
  max,
  onStep,
  format = (n) => String(n),
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onStep: (delta: number) => void;
  format?: (value: number) => string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-[13px_16px_12px_15px] border-2 border-plum/35 bg-cream/75 px-3.5 py-3 shadow-[2px_3px_0_var(--plum)]">
      <div>
        <p className="text-sm font-extrabold text-plum">{label}</p>
        <p className="font-display text-2xl leading-tight text-plum">
          {format(value)}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          className="min-h-11 size-11 p-0 text-lg"
          aria-label={`Decrease ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onStep(-1)}
        >
          <span aria-hidden="true">−</span>
        </Button>
        <Button
          variant="secondary"
          className="min-h-11 size-11 p-0 text-lg"
          aria-label={`Increase ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => onStep(1)}
        >
          <span aria-hidden="true">+</span>
        </Button>
      </div>
    </div>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <p className="text-sm font-extrabold text-plum">{label}</p>
      <div
        role="group"
        aria-label={label}
        className="mt-2 grid grid-cols-3 gap-1.5 rounded-[12px_15px_11px_14px] border-2 border-plum/35 bg-cream/65 p-1.5 shadow-[2px_2px_0_var(--plum)]"
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.value)}
              className={`min-h-11 rounded-[8px_10px_7px_9px] border px-2 py-2 text-xs font-extrabold transition-colors ${
                active
                  ? "border-plum bg-plum text-cream"
                  : "border-transparent text-plum-soft hover:bg-cream"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PileSettingsSheet({
  schedule,
  onClose,
}: {
  schedule: Schedule;
  onClose: () => void;
}) {
  const router = useRouter();
  const [settings, setSettings] = useState<PileSettingsFields>(() =>
    fieldsOf(schedule),
  );
  const [savingCount, setSavingCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef(settings);
  const versions = useRef<Partial<Record<keyof PileSettingsFields, number>>>({});
  const sendQueue = useRef<Promise<unknown>>(Promise.resolve());
  const onCloseRef = useRef(onClose);

  settingsRef.current = settings;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previousFocus =
      document.activeElement instanceof HTMLElement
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
  }, []);

  function save(patch: Partial<PileSettingsFields>) {
    const keys = Object.keys(patch) as (keyof PileSettingsFields)[];
    const before = settingsRef.current;
    const previous: Partial<PileSettingsFields> = {};
    for (const key of keys) {
      (previous as Record<string, unknown>)[key] = before[key];
    }

    setSettings((current) => ({ ...current, ...patch }));
    settingsRef.current = { ...settingsRef.current, ...patch };
    setSavingCount((count) => count + 1);
    setError(null);

    const tokens = keys.map((key) => {
      const version = (versions.current[key] ?? 0) + 1;
      versions.current[key] = version;
      return [key, version] as const;
    });

    // Serialize PATCHes so rapid stepper taps cannot land out of order.
    const request = sendQueue.current.then(() =>
      patchJson<PileSettingsResponse>(
        `/api/schedules/${schedule.id}/settings`,
        patch,
      ),
    );
    sendQueue.current = request.then(
      () => undefined,
      () => undefined,
    );

    void request
      .catch((caughtError) => {
        // Roll back only keys that have not been superseded by a newer save.
        setSettings((current) => {
          const next = { ...current };
          for (const [key, version] of tokens) {
            if (versions.current[key] === version) {
              (next as unknown as Record<string, unknown>)[key] = previous[key];
            }
          }
          return next;
        });

        if (isUnauthorized(caughtError)) {
          router.replace("/login");
          return;
        }
        setError(friendlyError(caughtError));
      })
      .finally(() => {
        setSavingCount((count) => Math.max(0, count - 1));
      });
  }

  const mixIn = settings.mixInMax;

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
        aria-labelledby="pile-settings-title"
        tabIndex={-1}
        className="ml-auto h-full w-full max-w-md overflow-y-auto border-l-2 border-plum bg-butter shadow-[-7px_0_0_rgba(67,36,63,0.18)]"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b-2 border-plum bg-butter/95 px-4 py-3 backdrop-blur-md">
          <div>
            <p
              id="pile-settings-title"
              className="font-display text-2xl font-normal text-plum"
            >
              Pile settings
            </p>
            <p className="text-[11px] font-bold text-plum-soft">
              {schedule.name}
              {savingCount > 0 ? " · Saving…" : ""}
            </p>
          </div>
          <Button
            variant="secondary"
            className="min-h-10 px-3 py-1.5"
            onClick={onClose}
            aria-label="Close settings"
          >
            <span aria-hidden="true" className="text-xl leading-none">
              ×
            </span>
            Close
          </Button>
        </div>

        <div className="space-y-6 px-4 py-6 sm:px-6">
          <section aria-label="Session shape" className="space-y-3">
            <h2 className="font-display text-2xl font-normal text-plum">
              Session shape
            </h2>
            <Stepper
              label="Quiz size"
              value={settings.quizSize}
              min={1}
              max={100}
              onStep={(delta) =>
                save({
                  quizSize: clamp(
                    settingsRef.current.quizSize + delta,
                    1,
                    100,
                  ),
                })
              }
            />
            <Stepper
              label="New per quiz"
              value={settings.newPerQuiz}
              min={0}
              max={50}
              onStep={(delta) =>
                save({
                  newPerQuiz: clamp(
                    settingsRef.current.newPerQuiz + delta,
                    0,
                    50,
                  ),
                })
              }
            />
            <Stepper
              label="Max new per day"
              value={settings.maxNewPerDay}
              min={0}
              max={200}
              onStep={(delta) =>
                save({
                  maxNewPerDay: clamp(
                    settingsRef.current.maxNewPerDay + delta,
                    0,
                    200,
                  ),
                })
              }
            />
          </section>

          <section aria-label="New words" className="space-y-3">
            <h2 className="font-display text-2xl font-normal text-plum">
              New words
            </h2>
            <Segmented
              label="New-term order"
              value={settings.newTermOrder}
              options={ORDER_OPTIONS}
              onChange={(newTermOrder) => save({ newTermOrder })}
            />
            <p className="text-xs font-semibold leading-5 text-plum-soft">
              Newest first follows the pile’s own order from the back. Random
              reshuffles each round.
            </p>
          </section>

          <section aria-label="Borrow reviews" className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <label
                htmlFor="mix-in-max"
                className="text-sm font-extrabold text-plum"
              >
                Borrow reviews from your other piles
              </label>
              <span className="font-display text-lg text-plum">
                {mixIn === 0 ? "Off" : mixIn}
              </span>
            </div>
            <input
              id="mix-in-max"
              type="range"
              min={0}
              max={20}
              step={1}
              value={mixIn}
              onChange={(event) => {
                const next = Number(event.target.value);
                setSettings((current) => ({ ...current, mixInMax: next }));
                settingsRef.current = { ...settingsRef.current, mixInMax: next };
              }}
              onPointerUp={() => save({ mixInMax: settingsRef.current.mixInMax })}
              onKeyUp={() => save({ mixInMax: settingsRef.current.mixInMax })}
              onBlur={() => save({ mixInMax: settingsRef.current.mixInMax })}
              className="min-h-8 w-full cursor-pointer accent-tangerine"
            />
            <p className="text-xs font-semibold leading-5 text-plum-soft">
              Borrowed reviews fill leftover slots after this pile’s own terms.
            </p>
          </section>

          <section aria-label="Pace and order" className="space-y-4">
            <h2 className="font-display text-2xl font-normal text-plum">
              Pace &amp; order
            </h2>
            <Segmented
              label="Pace"
              value={settings.pace}
              options={PACE_OPTIONS}
              onChange={(pace) => save({ pace })}
            />
            <button
              type="button"
              role="switch"
              aria-checked={settings.reviewsFirst}
              onClick={() => save({ reviewsFirst: !settings.reviewsFirst })}
              className="flex min-h-16 w-full items-center justify-between gap-3 rounded-[13px_16px_12px_15px] border-2 border-plum/35 bg-cream/75 px-3.5 py-3 text-left shadow-[2px_3px_0_var(--plum)]"
            >
              <span>
                <span className="block text-sm font-extrabold text-plum">
                  Reviews first
                </span>
                <span className="block text-xs font-semibold text-plum-soft">
                  Clear due reviews before new words.
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-plum transition-colors ${
                  settings.reviewsFirst ? "bg-tangerine" : "bg-cream"
                }`}
              >
                <span
                  className={`inline-block size-4 rounded-full bg-plum transition-transform ${
                    settings.reviewsFirst ? "translate-x-5" : "translate-x-0.5"
                  }`}
                />
              </span>
            </button>
          </section>

          {error ? (
            <p
              role="alert"
              className="rounded-xl border-2 border-danger bg-danger-soft px-3 py-2 text-xs font-bold leading-5 text-danger"
            >
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
