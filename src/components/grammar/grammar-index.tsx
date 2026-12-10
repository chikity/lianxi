"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { friendlyError, getJson, isUnauthorized } from "@/components/api";
import type {
  GrammarIndexResponse,
  GrammarPointSummary,
} from "@/components/api-types";
import { Spinner } from "@/components/button";

function groupByLevel(points: GrammarPointSummary[]) {
  const groups = new Map<number, GrammarPointSummary[]>();
  for (const point of points) {
    const group = groups.get(point.level) ?? [];
    group.push(point);
    groups.set(point.level, group);
  }
  return [...groups.entries()].sort((a, b) => a[0] - b[0]);
}

export function GrammarIndex() {
  const router = useRouter();
  const [points, setPoints] = useState<GrammarPointSummary[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let active = true;

    void getJson<GrammarIndexResponse>("/api/grammar?page=1&pageSize=100")
      .then((data) => {
        if (!active) return;
        setPoints(data.points);
        setStatus("ready");
      })
      .catch((caughtError: unknown) => {
        if (!active) return;
        if (isUnauthorized(caughtError)) {
          router.replace("/login");
          return;
        }
        setError(friendlyError(caughtError));
        setStatus("error");
      });

    return () => {
      active = false;
    };
  }, [router]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return points;
    return points.filter(
      (point) =>
        point.display.toLowerCase().includes(needle) ||
        point.key.toLowerCase().includes(needle),
    );
  }, [points, query]);

  const groups = useMemo(() => groupByLevel(filtered), [filtered]);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <header className="max-w-2xl">
        <p className="font-note text-sm font-semibold text-plum-soft">
          grammar library
        </p>
        <h1 className="mt-1 font-display text-4xl font-normal leading-tight text-plum sm:text-5xl">
          The patterns behind the sentences.
        </h1>
        <p className="mt-3 text-sm font-semibold leading-6 text-plum-soft">
          Points pulled from the sentence bank, grouped by the level where they
          first appear. Drafted explanations are marked for community review.
        </p>
      </header>

      <div className="mt-7 flex flex-wrap items-end justify-between gap-3">
        <label className="block w-full max-w-sm">
          <span className="sr-only">Search grammar points</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search grammar points…"
            className="h-12 w-full rounded-[13px_16px_12px_15px] border-2 border-plum bg-cream-light px-4 text-base font-semibold text-plum placeholder:font-normal placeholder:text-plum-soft/75 focus:bg-[var(--input-focus)]"
          />
        </label>
        {status === "ready" ? (
          <p className="text-xs font-extrabold uppercase tracking-wide text-plum-soft">
            {filtered.length} of {points.length} points
          </p>
        ) : null}
      </div>

      {status === "loading" ? (
        <p className="mt-10 flex items-center gap-2 text-sm font-bold text-plum">
          <Spinner /> Gathering grammar points…
        </p>
      ) : null}

      {status === "error" ? (
        <section
          role="alert"
          className="mt-8 rounded-[20px_15px_23px_14px] border-2 border-danger bg-danger-soft p-6 shadow-[5px_6px_0_var(--plum)]"
        >
          <h2 className="font-display text-2xl font-normal text-plum">
            The grammar shelf stuck.
          </h2>
          <p className="mt-2 text-sm font-semibold leading-6 text-danger">
            {error}
          </p>
        </section>
      ) : null}

      {status === "ready" && filtered.length === 0 ? (
        <p className="mt-10 rounded-[16px_20px_15px_19px] border-2 border-dashed border-plum/60 bg-cream/60 p-6 text-sm font-semibold text-plum-soft">
          No grammar points match “{query.trim()}”. Try a shorter search.
        </p>
      ) : null}

      <div className="mt-7 grid gap-7">
        {groups.map(([level, levelPoints]) => (
          <section key={level} aria-labelledby={`grammar-level-${level}`}>
            <div className="flex items-center gap-3">
              <h2
                id={`grammar-level-${level}`}
                className="font-display text-2xl font-normal text-plum"
              >
                HSK {level}
              </h2>
              <span className="h-0.5 flex-1 rounded-full bg-plum/15" />
              <span className="text-[10px] font-extrabold uppercase tracking-wide text-plum-soft">
                {levelPoints.length}
              </span>
            </div>

            <ol className="mt-3 overflow-hidden rounded-[18px_14px_21px_15px] border-2 border-plum bg-cream shadow-[5px_6px_0_var(--plum)]">
              {levelPoints.map((point, index) => (
                <li
                  key={point.key}
                  className={index > 0 ? "border-t border-dashed border-plum/25" : ""}
                >
                  <Link
                    href={`/grammar/${encodeURIComponent(point.key)}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-cream-light"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-hanzi text-lg font-medium leading-7 text-plum">
                        {point.display}
                      </span>
                      <span className="mt-0.5 block text-[11px] font-bold text-plum-soft">
                        {point.hasExplanation
                          ? "drafted explanation"
                          : "explanation coming"}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-[7px_9px_6px_8px] border border-plum/30 bg-butter-light px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide text-plum">
                      {point.frequency} {point.frequency === 1 ? "sentence" : "sentences"}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </main>
  );
}
