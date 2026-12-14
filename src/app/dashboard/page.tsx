"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  friendlyError,
  getJson,
  isUnauthorized,
  postJson,
} from "@/components/api";
import type {
  Schedule,
  SchedulesResponse,
  StatsResponse,
} from "@/components/api-types";
import { AppHeader } from "@/components/app-header";
import { Button, Spinner } from "@/components/button";
import { DailiesCard } from "@/components/dashboard/dailies-card";
import { LevelProgress } from "@/components/dashboard/level-progress";
import { PracticeHeatmap } from "@/components/dashboard/practice-heatmap";
import { RewindControl } from "@/components/dashboard/rewind-control";
import { ScheduleCard } from "@/components/dashboard/schedule-card";
import { BookIcon } from "@/components/icons";
import {
  prefetchOfflineSnapshots,
  syncOfflineOutbox,
} from "@/lib/offline-client";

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
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [error, setError] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const loadSchedules = useCallback(async () => {
    setStatus("loading");
    setError(null);

    try {
      const [scheduleResult, statsResult] = await Promise.all([
        getJson<SchedulesResponse>("/api/schedules"),
        getJson<StatsResponse>("/api/stats"),
      ]);

      if (!statsResult.onboardingCompleted) {
        router.replace("/welcome");
        return;
      }

      setSchedules(scheduleResult.schedules);
      setStats(statsResult);
      setStatus("ready");

      // Best-effort offline lane: drain any queued offline answers, then
      // refresh one device-local snapshot per non-frozen schedule. Never
      // blocks or changes the online dashboard path.
      void (async () => {
        await syncOfflineOutbox();
        await prefetchOfflineSnapshots(scheduleResult.schedules);
      })();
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

  useEffect(() => {
    function handleOnline() {
      void syncOfflineOutbox();
    }

    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, []);

  async function signOut() {
    if (isSigningOut) return;

    setIsSigningOut(true);
    setSignOutError(null);

    try {
      const result = await postJson<{ ok: boolean }>("/api/auth/logout");
      if (!result.ok) {
        throw new Error("We couldn’t sign you out. Please try again.");
      }
      router.replace("/login");
      router.refresh();
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }
      setSignOutError(friendlyError(caughtError));
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen overflow-hidden">
      <AppHeader action="signOut" />

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-14">
        <div className="animate-rise-in flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-7">
          <div className="relative">
            <h1 className="relative w-max max-w-full font-display text-[2.65rem] font-normal leading-[1.05] tracking-tight text-plum sm:text-5xl">
              Your study piles
              <span
                aria-hidden="true"
                className="absolute right-1 -bottom-2 left-1 h-2 -rotate-1 rounded-[50%] border-t-[3px] border-tangerine"
              />
            </h1>
            <p className="mt-3 max-w-lg text-base font-semibold leading-7 text-plum-soft sm:mt-5">
              Pick a pile to start a round.
            </p>
            <span
              aria-hidden="true"
              className="absolute -right-10 -top-3 rotate-12 font-display text-4xl text-tangerine sm:-right-16"
            >
              ✳
            </span>
          </div>

          {status === "ready" && stats ? (
            <div className="flex flex-col gap-2.5 sm:items-end sm:gap-3">
              <LevelProgress
                xp={stats.xp}
                level={stats.level}
                xpIntoLevel={stats.xpIntoLevel}
                xpForNextLevel={stats.xpForNextLevel}
              />
              {/* One row on phones: the two account controls line up with the
                  level card's width instead of stacking as right-hand orphans. */}
              <div className="flex w-full max-w-xs items-center justify-between gap-3 sm:w-auto sm:justify-end">
                <button
                  type="button"
                  onClick={() => void signOut()}
                  disabled={isSigningOut}
                  aria-label="Sign out"
                  className="sm:hidden text-xs font-extrabold text-plum-soft underline decoration-tangerine decoration-2 underline-offset-4 hover:text-plum disabled:opacity-60"
                >
                  {isSigningOut ? "Signing out…" : "Sign out"}
                </button>
                <RewindControl />
              </div>
              {signOutError ? (
                <p role="alert" className="sm:hidden text-xs font-bold text-danger">
                  {signOutError}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        {status === "ready" && schedules.length > 0 ? (
          <>
            <div className="mt-5 flex justify-end sm:hidden">
              <Link
                href="/studypad"
                aria-label="Open Studypad"
                className="inline-flex items-center gap-2 rounded-[10px_13px_9px_12px] border-2 border-plum/55 bg-butter-light px-3 py-2 text-xs font-extrabold text-plum shadow-[2px_2px_0_var(--plum)] transition-transform hover:-translate-y-0.5"
              >
                <BookIcon className="size-4" />
                <span>Studypad</span>
                <span className="font-normal text-plum-soft">saved words</span>
              </Link>
            </div>
            <section
              aria-label="Study piles"
              className="mt-4 grid gap-8 sm:mt-10 md:grid-cols-2"
            >
              {schedules.map((schedule) => (
                <ScheduleCard key={schedule.id} schedule={schedule} />
              ))}
            </section>
          </>
        ) : null}

        {status === "ready" && stats ? (
          <section
            aria-label="Your study progress"
            className="mt-10 grid items-start gap-7 lg:grid-cols-[0.9fr_1.1fr]"
          >
            <DailiesCard dailies={stats.dailies} />
            <PracticeHeatmap days={stats.heatmap} />
          </section>
        ) : null}

        <div aria-live="polite" className="sr-only">
          {status === "loading" ? "Loading study piles" : null}
          {status === "ready" ? `${schedules.length} study piles loaded` : null}
        </div>

        {status === "loading" ? <DashboardSkeleton /> : null}

        {status === "error" ? (
          <section
            role="alert"
            className="mt-10 -rotate-[0.4deg] rounded-[20px_15px_23px_14px] border-2 border-danger bg-danger-soft p-7 text-center shadow-[5px_6px_0_var(--plum)] sm:p-10"
          >
            <h2 className="font-display text-3xl font-normal text-plum">
              Couldn’t load your study piles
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
              No study piles yet
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm font-semibold leading-6 text-plum-soft">
              Study piles will appear here once content is available.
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

        {status === "loading" ? (
          <div className="mt-8 flex items-center justify-center gap-2 text-sm font-bold text-plum">
            <Spinner />
            Loading study piles…
          </div>
        ) : null}
      </main>
    </div>
  );
}
