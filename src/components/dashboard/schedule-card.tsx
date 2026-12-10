"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { friendlyError, isUnauthorized, postJson } from "@/components/api";
import type {
  FreezeScheduleResponse,
  HolidayScheduleResponse,
  Schedule,
} from "@/components/api-types";
import { Button, buttonStyles } from "@/components/button";
import { ForecastStrip } from "@/components/dashboard/forecast-strip";
import { PileSettingsSheet } from "@/components/dashboard/pile-settings-sheet";
import { ArrowRightIcon } from "@/components/icons";
import { nextUtcDayKey } from "@/lib/quiz/holidays";

export function ScheduleCard({ schedule }: { schedule: Schedule }) {
  const router = useRouter();
  const [frozen, setFrozen] = useState(schedule.frozen);
  const [holidayDays, setHolidayDays] = useState<string[]>(
    schedule.holidayDays ?? [],
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isWords = schedule.termType === "word";

  const tomorrow = nextUtcDayKey();
  const dayOffTomorrow = holidayDays.includes(tomorrow);

  useEffect(() => {
    setFrozen(schedule.frozen);
  }, [schedule.frozen]);

  useEffect(() => {
    setHolidayDays(schedule.holidayDays ?? []);
  }, [schedule.holidayDays]);

  async function toggleDayOff(): Promise<void> {
    if (isSaving) return;

    setIsSaving(true);
    setError(null);

    try {
      const result = await postJson<HolidayScheduleResponse>(
        `/api/schedules/${schedule.id}/holiday`,
        { date: tomorrow, remove: dayOffTomorrow },
      );
      setHolidayDays(result.holidayDays);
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

  async function updateFrozen(nextFrozen: boolean): Promise<boolean> {
    if (isSaving) return false;

    const previous = frozen;
    setFrozen(nextFrozen);
    setIsSaving(true);
    setError(null);

    try {
      const result = await postJson<FreezeScheduleResponse>(
        `/api/schedules/${schedule.id}/freeze`,
        { frozen: nextFrozen },
      );

      if (!result.ok) {
        throw new Error("That schedule didn’t change. Please try again.");
      }

      setFrozen(result.frozen);
      return true;
    } catch (caughtError) {
      setFrozen(previous);

      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return false;
      }

      setError(friendlyError(caughtError));
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  async function thawAndStudy() {
    if (await updateFrozen(false)) {
      router.push(`/study/${schedule.id}`);
    }
  }

  const shape = isWords
    ? "mr-2 -rotate-[0.65deg] rounded-[23px_15px_25px_13px]"
    : "ml-2 rotate-[0.65deg] rounded-[15px_25px_13px_23px]";
  const paper = frozen
    ? "border-plum/45 bg-[var(--frozen-surface)] shadow-[5px_6px_0_rgba(67,36,63,0.25)]"
    : `${isWords ? "bg-pink" : "bg-lilac"} border-plum shadow-[5px_6px_0_var(--plum)]`;

  return (
    <article
      aria-busy={isSaving}
      className={`relative border-2 p-5 sm:p-6 ${shape} ${paper}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <span className="inline-block -rotate-1 rounded-[5px_7px_4px_6px] bg-plum px-2.5 py-1 font-note text-[10px] font-semibold text-cream">
            {isWords ? "WORDS TO KNOW" : "CHARACTER CORNER"}
          </span>
          <h2 className="mt-3 font-display text-[28px] font-normal leading-tight tracking-tight text-plum">
            {schedule.name}
          </h2>
          {frozen ? (
            <p className="mt-2 inline-block rotate-1 rounded-md border border-plum/40 bg-cream/70 px-2 py-1 text-[11px] font-extrabold text-plum">
              Frozen — taking a rest
            </p>
          ) : null}
          {dayOffTomorrow ? (
            <p className="mt-2 inline-block -rotate-1 rounded-md border border-plum/30 bg-butter-light/85 px-2 py-1 text-[11px] font-extrabold text-plum">
              Day off: tomorrow
            </p>
          ) : null}
        </div>
        <div className="flex items-start gap-2">
          <button
            type="button"
            aria-label="Pile settings"
            title="Pile settings"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-[9px_11px_8px_10px] border-2 border-plum/40 bg-cream/70 text-base text-plum transition-colors hover:bg-butter-light focus-visible:outline-3 focus-visible:outline-plum"
          >
            <span aria-hidden="true">⚙</span>
          </button>
          <span aria-hidden="true" className="font-display text-3xl text-tangerine">
            {frozen ? "❄" : isWords ? "✳" : "字"}
          </span>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <span className="rounded-full border-2 border-plum bg-cream/75 px-3 py-1 text-xs font-extrabold text-plum">
          {schedule.dueCount} due
        </span>
        <span className="rounded-full border-2 border-plum bg-cream/75 px-3 py-1 text-xs font-extrabold text-plum">
          {schedule.newAvailable} new
        </span>
      </div>

      <div className="mt-5">
        <ForecastStrip
          days={schedule.forecast ?? []}
          holidayDays={holidayDays}
        />
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
        {frozen ? (
          <Button variant="accent" onClick={() => void thawAndStudy()} disabled={isSaving}>
            {isSaving ? "Thawing…" : "Thaw and study"}
            {!isSaving ? <ArrowRightIcon /> : null}
          </Button>
        ) : (
          <>
            <Button
              variant="secondary"
              className="min-h-10 px-3 py-1.5 text-xs"
              aria-pressed={dayOffTomorrow}
              title={
                dayOffTomorrow
                  ? "No new reviews land tomorrow — tap to undo"
                  : "No new reviews land tomorrow"
              }
              onClick={() => void toggleDayOff()}
              disabled={isSaving}
            >
              {dayOffTomorrow ? "Remove day off" : "Day off"}
            </Button>
            <Button variant="secondary" className="min-h-10 px-3 py-1.5 text-xs" onClick={() => void updateFrozen(true)} disabled={isSaving}>
              Freeze
            </Button>
            <Link
              href={`/study/${schedule.id}`}
              aria-label={`Study ${schedule.name}`}
              className={buttonStyles("primary", "min-w-[94px] px-4")}
            >
              Study
              <ArrowRightIcon className="text-butter" />
            </Link>
          </>
        )}
      </div>

      {error ? (
        <p role="alert" className="mt-4 rounded-xl border-2 border-danger bg-danger-soft px-3 py-2 text-xs font-bold leading-5 text-danger">
          {error}
        </p>
      ) : null}

      {settingsOpen ? (
        <PileSettingsSheet
          schedule={schedule}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
    </article>
  );
}
