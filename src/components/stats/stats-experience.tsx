"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { friendlyError, getJson, isUnauthorized } from "@/components/api";
import type {
  CategoryWindowStats,
  StatsResponse,
  StatsWindowKey,
  WindowStats,
} from "@/components/api-types";
import { Button, Spinner } from "@/components/button";
import { PracticeHeatmap } from "@/components/dashboard/practice-heatmap";

const CATEGORIES = [
  { key: "words", label: "Words" },
  { key: "hanzi", label: "Characters" },
  { key: "sentences", label: "Sentences" },
] as const;

type CategoryKey = (typeof CATEGORIES)[number]["key"];

const WINDOWS: { key: StatsWindowKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "thisWeek", label: "This week" },
  { key: "lastWeek", label: "Last week" },
  { key: "allTime", label: "All time" },
];

function Metric({
  label,
  value,
  percent,
  statKey,
}: {
  label: string;
  value: string;
  percent: number;
  statKey: string;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <dt className="text-[10px] font-extrabold uppercase tracking-wide text-plum-soft">
          {label}
        </dt>
        <dd data-stat={statKey} className="text-sm font-extrabold text-plum">
          {value}
        </dd>
      </div>
      <span className="mt-1.5 block h-2 overflow-hidden rounded-full border border-plum/10 bg-cream">
        <span
          className="block h-full rounded-full bg-tangerine"
          style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
        />
      </span>
    </div>
  );
}

function WindowCard({
  windowKey,
  label,
  stats,
  maxima,
}: {
  windowKey: StatsWindowKey;
  label: string;
  stats: CategoryWindowStats;
  maxima: { terms: number; questions: number; newTerms: number };
}) {
  return (
    <article
      data-window={windowKey}
      className="rounded-[14px_18px_13px_17px] border-2 border-plum bg-cream p-4 shadow-[3px_4px_0_var(--plum)]"
    >
      <h3 className="font-display text-2xl font-normal text-plum">{label}</h3>
      <dl className="mt-4 grid gap-3.5">
        <Metric
          label="Terms"
          value={String(stats.termsStudied)}
          percent={(stats.termsStudied / maxima.terms) * 100}
          statKey="termsStudied"
        />
        <Metric
          label="Questions"
          value={String(stats.questions)}
          percent={(stats.questions / maxima.questions) * 100}
          statKey="questions"
        />
        <Metric
          label="Accuracy"
          value={`${stats.accuracyPercent}%`}
          percent={stats.accuracyPercent}
          statKey="accuracyPercent"
        />
        <Metric
          label="New"
          value={String(stats.newTerms)}
          percent={(stats.newTerms / maxima.newTerms) * 100}
          statKey="newTerms"
        />
      </dl>
    </article>
  );
}

export function StatsExperience() {
  const router = useRouter();
  const [data, setData] = useState<StatsResponse | null>(null);
  const [category, setCategory] = useState<CategoryKey>("words");
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus("loading");
    setError(null);

    try {
      const stats = await getJson<StatsResponse>("/api/stats");
      setData(stats);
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
    void load();
  }, [load]);

  if (status === "loading") {
    return (
      <main className="mx-auto flex min-h-[50vh] max-w-4xl items-center justify-center px-4 py-12">
        <p className="flex items-center gap-2 text-sm font-bold text-plum">
          <Spinner /> Loading statistics…
        </p>
      </main>
    );
  }

  if (status === "error" || !data) {
    return (
      <main className="mx-auto flex min-h-[50vh] max-w-md items-center px-4 py-12">
        <section
          role="alert"
          className="w-full rounded-[20px_15px_23px_14px] border-2 border-danger bg-danger-soft p-7 text-center shadow-[5px_6px_0_var(--plum)]"
        >
          <h1 className="font-display text-3xl font-normal text-plum">
            Couldn’t load statistics
          </h1>
          <p className="mt-3 text-sm font-semibold leading-6 text-danger">
            {error ?? "Something went wrong."}
          </p>
          <Button variant="secondary" className="mt-6" onClick={() => void load()}>
            Try again
          </Button>
        </section>
      </main>
    );
  }

  const categoryStats: WindowStats = data.windowStats;
  const currentStats = categoryStats[category];
  const maxima = {
    terms: Math.max(1, ...WINDOWS.map((window) => currentStats[window.key].termsStudied)),
    questions: Math.max(1, ...WINDOWS.map((window) => currentStats[window.key].questions)),
    newTerms: Math.max(1, ...WINDOWS.map((window) => currentStats[window.key].newTerms)),
  };

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <header>
        <h1 className="font-display text-[2.75rem] font-normal leading-[1.05] tracking-tight text-plum sm:text-5xl">
          Your study statistics
        </h1>
        <p className="mt-4 max-w-xl text-sm font-semibold leading-6 text-plum-soft">
          Words, characters, and sentences for today, this week, last week,
          and all time.
        </p>
      </header>

      <div
        role="tablist"
        aria-label="Study category"
        className="relative mt-8 flex flex-wrap gap-2 rounded-[14px_18px_13px_17px] border-2 border-plum bg-cream/70 p-2 shadow-[3px_4px_0_var(--plum)] sm:w-max"
      >
        <span aria-hidden="true" className="absolute -top-2.5 left-8 h-5 w-16 rotate-2 border-x border-plum/10 bg-butter-light/85" />
        {CATEGORIES.map((entry) => {
          const active = entry.key === category;
          return (
            <button
              key={entry.key}
              type="button"
              role="tab"
              aria-selected={active}
              data-category-tab={entry.key}
              onClick={() => setCategory(entry.key)}
              className={`min-h-10 rounded-[10px_13px_9px_12px] border-2 border-plum px-4 text-xs font-extrabold text-plum shadow-[3px_3px_0_var(--plum)] transition-transform hover:-translate-y-px ${
                active ? "bg-tangerine" : "bg-butter-light"
              }`}
            >
              {entry.label}
            </button>
          );
        })}
      </div>

      <section
        role="tabpanel"
        aria-label={`${CATEGORIES.find((entry) => entry.key === category)?.label} stats`}
        data-category={category}
        className="mt-5 grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-4"
      >
        {WINDOWS.map((window) => (
          <WindowCard
            key={window.key}
            windowKey={window.key}
            label={window.label}
            stats={categoryStats[category][window.key]}
            maxima={maxima}
          />
        ))}
      </section>

      <div className="mt-10">
        <PracticeHeatmap days={data.heatmap} />
      </div>
    </main>
  );
}
