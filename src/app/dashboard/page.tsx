"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  friendlyError,
  getJson,
  isUnauthorized,
} from "@/components/api";
import type { Schedule, SchedulesResponse } from "@/components/api-types";
import { AppHeader } from "@/components/app-header";
import { Button, buttonStyles, Spinner } from "@/components/button";
import { ArrowRightIcon, BookIcon } from "@/components/icons";

function ScheduleCard({ schedule }: { schedule: Schedule }) {
  return (
    <article className="group flex flex-col rounded-2xl border border-stone-200/90 bg-white p-6 shadow-[0_10px_35px_-24px_rgba(68,64,60,0.4)] transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-[0_18px_40px_-24px_rgba(6,95,70,0.25)] sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
          <span className="size-1.5 rounded-full bg-emerald-600" />
          {schedule.termType === "word" ? "Words" : "Hanzi"}
        </span>
        <BookIcon className="size-5 text-stone-300 transition-colors group-hover:text-emerald-600" />
      </div>

      <h2 className="mt-5 font-display text-2xl font-semibold tracking-tight text-stone-950">
        {schedule.name}
      </h2>

      <div className="mt-5 flex flex-wrap gap-2">
        <span className="rounded-lg bg-stone-100 px-3 py-1.5 text-sm font-medium text-stone-700">
          {schedule.dueCount} due
        </span>
        <span className="rounded-lg bg-stone-100 px-3 py-1.5 text-sm font-medium text-stone-700">
          {schedule.newAvailable} new
        </span>
      </div>

      <Link
        href={`/study/${schedule.id}`}
        aria-label={`Study ${schedule.name}`}
        className={buttonStyles("primary", "mt-7 w-full")}
      >
        Study
        <ArrowRightIcon />
      </Link>
    </article>
  );
}

function DashboardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="mt-9 grid gap-5 md:grid-cols-2 motion-safe:animate-pulse"
    >
      {[0, 1].map((item) => (
        <div
          key={item}
          className="h-64 rounded-2xl border border-stone-200/70 bg-white/70 p-7"
        >
          <div className="h-6 w-20 rounded-full bg-stone-200/80" />
          <div className="mt-6 h-7 w-2/3 rounded-lg bg-stone-200/80" />
          <div className="mt-6 flex gap-2">
            <div className="h-8 w-16 rounded-lg bg-stone-100" />
            <div className="h-8 w-16 rounded-lg bg-stone-100" />
          </div>
          <div className="mt-7 h-11 rounded-xl bg-stone-200/70" />
        </div>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [error, setError] = useState<string | null>(null);

  const loadSchedules = useCallback(async () => {
    setStatus("loading");
    setError(null);

    try {
      const result = await getJson<SchedulesResponse>("/api/schedules");
      setSchedules(result.schedules);
      setStatus("ready");
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }

      setError(friendlyError(caughtError));
      setStatus("error");
    }
  }, [router]);

  useEffect(() => {
    void loadSchedules();
  }, [loadSchedules]);

  const totalDue = schedules.reduce((total, schedule) => total + schedule.dueCount, 0);
  const totalNew = schedules.reduce(
    (total, schedule) => total + schedule.newAvailable,
    0,
  );

  return (
    <div className="min-h-screen">
      <AppHeader action="signOut" />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="animate-rise-in flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800">
              Your study space
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-stone-950 sm:text-5xl">
              Your practice
            </h1>
            <p className="mt-3 max-w-lg text-base leading-7 text-stone-600">
              Choose a schedule and settle into a focused round of review.
            </p>
          </div>

          {status === "ready" && schedules.length > 0 ? (
            <div className="flex gap-6 border-l-2 border-emerald-200 pl-5 sm:justify-end">
              <div>
                <p className="font-display text-3xl font-semibold text-stone-900">
                  {totalDue}
                </p>
                <p className="mt-1 text-xs font-medium uppercase tracking-wide text-stone-500">
                  Due now
                </p>
              </div>
              <div>
                <p className="font-display text-3xl font-semibold text-stone-900">
                  {totalNew}
                </p>
                <p className="mt-1 text-xs font-medium uppercase tracking-wide text-stone-500">
                  New to learn
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <div aria-live="polite" className="sr-only">
          {status === "loading" ? "Loading your schedules" : null}
          {status === "ready" ? `${schedules.length} schedules loaded` : null}
        </div>

        {status === "loading" ? <DashboardSkeleton /> : null}

        {status === "error" ? (
          <section
            role="alert"
            className="mt-9 rounded-2xl border border-rose-200 bg-white p-7 text-center shadow-sm sm:p-10"
          >
            <h2 className="font-display text-2xl font-semibold text-stone-900">
              We couldn’t load your schedules
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-stone-600">
              {error}
            </p>
            <Button className="mt-6" onClick={() => void loadSchedules()}>
              Try again
            </Button>
          </section>
        ) : null}

        {status === "ready" && schedules.length === 0 ? (
          <section className="mt-9 rounded-3xl border border-dashed border-stone-300 bg-white/70 px-6 py-16 text-center sm:py-20">
            <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
              <BookIcon className="size-6" />
            </span>
            <h2 className="mt-5 font-display text-2xl font-semibold text-stone-900">
              No schedules yet — did the content import run?
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-stone-600">
              Once your study schedules are available, they’ll appear here.
            </p>
            <Button
              variant="secondary"
              className="mt-6"
              onClick={() => void loadSchedules()}
            >
              Check again
            </Button>
          </section>
        ) : null}

        {status === "ready" && schedules.length > 0 ? (
          <section aria-label="Study schedules" className="mt-9 grid gap-5 md:grid-cols-2">
            {schedules.map((schedule) => (
              <ScheduleCard key={schedule.id} schedule={schedule} />
            ))}
          </section>
        ) : null}

        {status === "loading" ? (
          <div className="mt-6 flex items-center justify-center gap-2 text-sm text-stone-500">
            <Spinner />
            Gathering your practice…
          </div>
        ) : null}
      </main>
    </div>
  );
}
