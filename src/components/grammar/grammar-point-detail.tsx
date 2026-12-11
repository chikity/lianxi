"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { friendlyError, getJson, isUnauthorized } from "@/components/api";
import type { GrammarPointResponse } from "@/components/api-types";
import { Spinner } from "@/components/button";
import { ExampleSentence } from "@/components/example-sentence";

export function GrammarPointDetail({ pointKey }: { pointKey: string }) {
  const router = useRouter();
  const [data, setData] = useState<GrammarPointResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    void getJson<GrammarPointResponse>(
      `/api/grammar/${encodeURIComponent(pointKey)}`,
    )
      .then((response) => {
        if (!active) return;
        setData(response);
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
  }, [pointKey, router]);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <Link
        href="/grammar"
        className="-ml-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-extrabold uppercase tracking-wide text-plum-soft transition-colors hover:bg-cream/60 hover:text-plum"
      >
        <span aria-hidden="true">←</span> Grammar library
      </Link>

      {status === "loading" ? (
        <p className="mt-8 flex items-center gap-2 text-sm font-bold text-plum">
          <Spinner /> Loading grammar point…
        </p>
      ) : null}

      {status === "error" ? (
        <section
          role="alert"
          className="mt-8 rounded-[20px_15px_23px_14px] border-2 border-danger bg-danger-soft p-6 shadow-[5px_6px_0_var(--plum)]"
        >
          <h1 className="font-display text-2xl font-normal text-plum">
            Grammar point not found
          </h1>
          <p className="mt-2 text-sm font-semibold leading-6 text-danger">
            {error}
          </p>
        </section>
      ) : null}

      {status === "ready" && data ? (
        <>
          <header className="mt-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-[7px_9px_6px_8px] border border-plum/35 bg-butter-light px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide text-plum">
                HSK {data.level}
              </span>
              <span className="rounded-[7px_9px_6px_8px] border border-plum/25 bg-cream px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide text-plum-soft">
                {data.frequency}{" "}
                {data.frequency === 1 ? "sentence" : "sentences"}
              </span>
            </div>
            <h1 className="mt-3 font-hanzi text-4xl font-medium leading-tight text-plum sm:text-5xl">
              {data.point.display}
            </h1>
          </header>

          {data.explanation ? (
            <section
              aria-labelledby="grammar-explanation-heading"
              className="relative mt-6 -rotate-[0.3deg] rounded-[20px_15px_23px_14px] border-2 border-plum bg-cream p-5 shadow-[5px_6px_0_var(--plum)] sm:p-7"
            >
              <span aria-hidden="true" className="absolute -top-3 left-10 h-6 w-20 rotate-2 border-x border-plum/10 bg-butter-light/85" />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="grammar-explanation-heading"
                  className="font-display text-2xl font-normal text-plum"
                >
                  How it works
                </h2>
                <span className="rotate-2 rounded-[7px_9px_6px_8px] border border-plum/30 bg-tangerine px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide text-plum">
                  draft
                </span>
              </div>
              <p className="mt-4 text-base font-semibold leading-8 text-plum">
                {data.explanation}
              </p>
              <p className="mt-4 border-t border-dashed border-plum/25 pt-3 text-[11px] font-bold text-plum-soft">
                drafted explanation — community review welcome
              </p>
            </section>
          ) : (
            <section
              aria-label="explanation pending"
              className="mt-6 rounded-[18px_14px_21px_15px] border-2 border-dashed border-plum/50 bg-cream/60 p-5"
            >
              <h2 className="font-display text-xl font-normal text-plum">
                No explanation yet
              </h2>
              <p className="mt-2 text-sm font-semibold leading-6 text-plum-soft">
                This point does not have an explanation yet.
              </p>
            </section>
          )}

          <section aria-labelledby="grammar-examples-heading" className="mt-8">
            <div className="flex items-center gap-3">
              <h2
                id="grammar-examples-heading"
                className="font-display text-2xl font-normal text-plum"
              >
                Example sentences
              </h2>
              <span className="h-0.5 flex-1 rounded-full bg-plum/15" />
            </div>
            <div className="mt-4 grid gap-4">
              {data.sentences.map((sentence) => (
                <ExampleSentence
                  key={sentence.id}
                  sentence={sentence}
                  showLevel
                />
              ))}
            </div>
          </section>
        </>
      ) : null}
    </main>
  );
}
