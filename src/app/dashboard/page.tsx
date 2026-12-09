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
  const isWords = schedule.termType === "word";

  return (
    <article
      className={`relative border-2 border-plum p-5 shadow-[5px_6px_0_var(--plum)] sm:p-6 ${
        isWords
          ? "mr-2 -rotate-[0.65deg] rounded-[23px_15px_25px_13px] bg-pink"
          : "ml-2 rotate-[0.65deg] rounded-[15px_25px_13px_23px] bg-lilac"
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <span className="inline-block -rotate-1 rounded-[5px_7px_4px_6px] bg-plum px-2.5 py-1 font-note text-[10px] font-semibold text-cream">
            {isWords ? "WORDS TO KNOW" : "CHARACTER CORNER"}
          </span>
          <h2 className="mt-3 font-display text-[28px] font-normal leading-tight tracking-tight text-plum">
            {schedule.name}
          </h2>
        </div>
        <span aria-hidden="true" className="font-display text-3xl text-tangerine">
          {isWords ? "✳" : "字"}
        </span>
      </div>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full border-2 border-plum bg-cream/75 px-3 py-1 text-xs font-extrabold text-plum">
            {schedule.dueCount} due
          </span>
          <span className="rounded-full border-2 border-plum bg-cream/75 px-3 py-1 text-xs font-extrabold text-plum">
            {schedule.newAvailable} new
          </span>
        </div>

        <Link
          href={`/study/${schedule.id}`}
          aria-label={`Study ${schedule.name}`}
          className={buttonStyles("primary", "min-w-[94px] px-4")}
        >
          Study
          <ArrowRightIcon className="text-butter" />
        </Link>
      </div>
    </article>
  );
}

function DashboardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="mt-10 grid gap-8 md:grid-cols-2 motion-safe:animate-pulse"
    >
      {[0, 1].map((item) => (
        <div
          key={item}
          className={`h-60 border-2 border-plum/45 p-6 shadow-[5px_6px_0_rgba(67,36,63,0.25)] ${
            item === 0
              ? "mr-2 -rotate-[0.65deg] rounded-[23px_15px_25px_13px] bg-pink/65"
              : "ml-2 rotate-[0.65deg] rounded-[15px_25px_13px_23px] bg-lilac/65"
          }`}
        >
          <div className="h-6 w-24 rounded-md bg-plum/15" />
          <div className="mt-5 h-8 w-2/3 rounded-lg bg-plum/15" />
          <div className="mt-7 flex gap-2">
            <div className="h-8 w-16 rounded-full bg-cream/60" />
            <div className="h-8 w-16 rounded-full bg-cream/60" />
          </div>
          <div className="ml-auto mt-6 h-11 w-24 rounded-xl bg-plum/15" />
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
    <div className="min-h-screen overflow-hidden">
      <AppHeader action="signOut" />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="animate-rise-in flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between">
          <div className="relative">
            <p className="font-note text-sm font-semibold text-plum">
              TODAY’S LITTLE STACK
            </p>
            <h1 className="relative mt-2 w-max max-w-full font-display text-[2.65rem] font-normal leading-[1.05] tracking-tight text-plum sm:text-5xl">
              Ready when you are.
              <span
                aria-hidden="true"
                className="absolute right-1 -bottom-2 left-1 h-2 -rotate-1 rounded-[50%] border-t-[3px] border-tangerine"
              />
            </h1>
            <p className="mt-5 max-w-lg text-base font-semibold leading-7 text-plum-soft">
              Pick a pile. We’ll keep it breezy.
            </p>
            <span
              aria-hidden="true"
              className="absolute -right-10 -top-3 rotate-12 font-display text-4xl text-tangerine sm:-right-16"
            >
              ✳
            </span>
          </div>

          {status === "ready" && schedules.length > 0 ? (
            <aside
              aria-label="Practice totals"
              className="flex w-max rotate-1 gap-6 rounded-[13px_17px_12px_15px] border-2 border-plum bg-cream px-5 py-3 shadow-[3px_4px_0_var(--plum)]"
            >
              <div>
                <p className="font-display text-3xl font-normal leading-none text-plum">
                  {totalDue}
                </p>
                <p className="mt-1 text-[11px] font-extrabold uppercase tracking-wide text-plum-soft">
                  Due now
                </p>
              </div>
              <div>
                <p className="font-display text-3xl font-normal leading-none text-plum">
                  {totalNew}
                </p>
                <p className="mt-1 text-[11px] font-extrabold uppercase tracking-wide text-plum-soft">
                  New to learn
                </p>
              </div>
            </aside>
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
            className="mt-10 -rotate-[0.4deg] rounded-[20px_15px_23px_14px] border-2 border-danger bg-danger-soft p-7 text-center shadow-[5px_6px_0_var(--plum)] sm:p-10"
          >
            <h2 className="font-display text-3xl font-normal text-plum">
              We couldn’t load your schedules
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm font-semibold leading-6 text-danger">
              {error}
            </p>
            <Button variant="secondary" className="mt-6" onClick={() => void loadSchedules()}>
              Try again
            </Button>
          </section>
        ) : null}

        {status === "ready" && schedules.length === 0 ? (
          <section className="mt-10 rotate-[0.35deg] rounded-[24px_17px_26px_15px] border-2 border-dashed border-plum bg-cream/80 px-6 py-16 text-center shadow-[5px_6px_0_var(--plum)] sm:py-20">
            <span className="mx-auto flex size-14 -rotate-6 items-center justify-center rounded-[48%_42%_46%_43%] border-2 border-plum bg-tangerine text-plum shadow-[2px_3px_0_var(--plum)]">
              <BookIcon className="size-6" />
            </span>
            <h2 className="mx-auto mt-6 max-w-md font-display text-3xl font-normal leading-tight text-plum">
              No schedules yet — did the content import run?
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm font-semibold leading-6 text-plum-soft">
              When your words and hanzi arrive, they’ll wait for you here.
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
          <>
            <section
              aria-label="Study schedules"
              className="mt-10 grid gap-8 md:grid-cols-2"
            >
              {schedules.map((schedule) => (
                <ScheduleCard key={schedule.id} schedule={schedule} />
              ))}
            </section>
            <p className="ml-2 mt-8 -rotate-1 font-note text-sm font-medium text-plum">
              A few minutes absolutely counts.
            </p>
          </>
        ) : null}

        {status === "loading" ? (
          <div className="mt-8 flex items-center justify-center gap-2 text-sm font-bold text-plum">
            <Spinner />
            Gathering your study stack…
          </div>
        ) : null}
      </main>
    </div>
  );
}
