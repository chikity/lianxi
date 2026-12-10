"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { friendlyError, getJson, isUnauthorized } from "@/components/api";
import type { SearchResponse, TermType } from "@/components/api-types";
import { Button, Spinner } from "@/components/button";
import { SearchResults } from "@/components/search/search-results";
import { TermSheet } from "@/components/term-sheet/term-sheet";
import type { TermReference } from "@/components/term-sheet/types";

type SearchStatus = "idle" | "loading" | "ready" | "error";

export function SearchExperience() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [type, setType] = useState<TermType>("word");
  const [page, setPage] = useState(1);
  const [hasSearched, setHasSearched] = useState(false);
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [selectedTerm, setSelectedTerm] = useState<TermReference | null>(null);
  const lastRequest = useRef<string | null>(null);

  const loadResults = useCallback(async () => {
    if (!hasSearched) return;

    setStatus("loading");
    setError(null);

    const params = new URLSearchParams({
      q: query,
      type,
      page: String(page),
    });

    try {
      const result = await getJson<SearchResponse>(`/api/search?${params.toString()}`);
      setResponse(result);
      setStatus("ready");
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }

      setError(friendlyError(caughtError));
      setStatus("error");
    }
  }, [hasSearched, page, query, router, type]);

  useEffect(() => {
    if (!hasSearched) return;

    const requestKey = `${type}:${page}:${query}`;
    if (lastRequest.current === requestKey) return;
    lastRequest.current = requestKey;
    void loadResults();
  }, [hasSearched, loadResults, page, query, type]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || status === "loading") return;

    setResponse(null);
    setQuery(trimmed);
    setPage(1);
    setHasSearched(true);
  }

  function changeType(nextType: TermType) {
    if (nextType === type || status === "loading") return;

    setResponse(null);
    setType(nextType);
    setPage(1);
    setStatus(hasSearched ? "loading" : "idle");
  }

  function goToPage(nextPage: number) {
    setResponse(null);
    setPage(nextPage);
  }

  const closeSheet = useCallback(() => setSelectedTerm(null), []);
  const totalPages = response ? Math.max(1, Math.ceil(response.total / response.pageSize)) : 1;
  const typeLabel = type === "word" ? "words" : "characters";

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <header className="relative max-w-xl">
        <p className="font-note text-xs font-semibold text-plum">THE CLUB CARD CATALOGUE</p>
        <h1 className="mt-2 font-display text-[2.75rem] font-normal leading-[1.05] tracking-tight text-plum sm:text-5xl">
          Find a familiar face.
        </h1>
        <p className="mt-4 text-sm font-semibold leading-6 text-plum-soft">
          Look up a word or character, then adjust how well you know it.
        </p>
        <span aria-hidden="true" className="absolute -right-2 -top-4 rotate-12 font-display text-5xl text-tangerine sm:-right-16">✳</span>
      </header>

      <section aria-label="Search terms" className="mt-8 rounded-[20px_15px_23px_14px] border-2 border-plum bg-cream p-5 shadow-[5px_6px_0_var(--plum)] sm:p-6">
        <form onSubmit={submitSearch}>
          <label htmlFor="term-search" className="block text-sm font-extrabold text-plum">
            Word, reading, or meaning
          </label>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <input
              id="term-search"
              type="search"
              required
              value={input}
              onChange={(event) => setInput(event.target.value)}
              disabled={status === "loading"}
              placeholder="Try 一下儿, yi1 xia4, or ‘one’"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              className="h-13 min-w-0 flex-1 rounded-[13px_16px_12px_15px] border-2 border-plum bg-cream-light px-4 text-base font-semibold text-plum placeholder:text-sm placeholder:font-normal placeholder:text-plum-soft/75 focus:bg-[var(--input-focus)] disabled:opacity-60"
            />
            <Button type="submit" variant="accent" disabled={!input.trim() || status === "loading"}>
              {status === "loading" ? <Spinner /> : null}
              {status === "loading" ? "Searching…" : "Search"}
            </Button>
          </div>
        </form>

        <div className="mt-5 flex items-center gap-3" aria-label="Result type">
          <span className="text-[11px] font-extrabold uppercase tracking-wide text-plum-soft">Show</span>
          {(["word", "hanzi"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={type === option}
              disabled={status === "loading"}
              onClick={() => changeType(option)}
              className={`min-h-10 rounded-full border-2 border-plum px-4 text-xs font-extrabold text-plum transition-transform hover:-translate-y-px disabled:opacity-55 ${
                type === option ? "bg-lilac shadow-[2px_2px_0_var(--plum)]" : "bg-butter-light"
              }`}
            >
              {option === "word" ? "Words" : "Characters"}
            </button>
          ))}
        </div>
      </section>

      <div className="mt-8">
        {status === "idle" ? (
          <section className="rounded-[17px_22px_15px_20px] border-2 border-dashed border-plum bg-cream/70 p-7 text-center">
            <span aria-hidden="true" className="font-display text-4xl text-tangerine">✳</span>
            <h2 className="mt-3 font-display text-2xl font-normal text-plum">The catalogue is ready.</h2>
            <p className="mt-2 text-sm font-semibold leading-6 text-plum-soft">
              Search Chinese, marked or numbered pinyin, or an English meaning.
            </p>
          </section>
        ) : null}

        {status === "loading" ? (
          <div role="status">
            <div className="grid gap-4 motion-safe:animate-pulse" aria-hidden="true">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-44 rounded-[16px] border-2 border-plum/25 bg-cream/60 p-5">
                  <div className="h-9 w-24 rounded bg-plum/10" />
                  <div className="mt-4 h-5 w-28 rounded bg-plum/10" />
                  <div className="mt-4 h-4 w-3/4 rounded bg-plum/10" />
                </div>
              ))}
            </div>
            <p className="mt-5 flex items-center justify-center gap-2 text-sm font-bold text-plum">
              <Spinner /> Looking through the {typeLabel}…
            </p>
          </div>
        ) : null}

        {status === "error" ? (
          <section role="alert" className="rounded-[16px] border-2 border-danger bg-danger-soft p-6 text-center shadow-[4px_5px_0_var(--plum)]">
            <h2 className="font-display text-2xl font-normal text-plum">The catalogue drawer stuck.</h2>
            <p className="mt-2 text-sm font-bold leading-6 text-danger">{error}</p>
            <Button variant="secondary" className="mt-4" onClick={() => void loadResults()}>Try again</Button>
          </section>
        ) : null}

        {status === "ready" && response ? (
          <>
            <div aria-live="polite" className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-2xl font-normal text-plum">
                {response.total} {response.total === 1 ? "match" : "matches"}
              </h2>
              <p className="text-xs font-bold text-plum-soft">for “{query}”</p>
            </div>

            {response.results.length === 0 ? (
              <section className="rounded-[17px_22px_15px_20px] border-2 border-dashed border-plum bg-cream p-7 text-center">
                <h3 className="font-display text-2xl font-normal text-plum">Nothing on this shelf yet.</h3>
                <p className="mt-2 text-sm font-semibold leading-6 text-plum-soft">
                  Try another spelling or switch between Words and Characters.
                </p>
              </section>
            ) : (
              <SearchResults results={response.results} onSelect={setSelectedTerm} />
            )}

            {response.total > response.pageSize ? (
              <nav aria-label="Search result pages" className="mt-7 flex items-center justify-between gap-3">
                <Button variant="secondary" className="min-h-10 px-3 text-xs" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
                  <span aria-hidden="true">←</span> Previous
                </Button>
                <span className="text-xs font-extrabold text-plum-soft">Page {page} of {totalPages}</span>
                <Button variant="secondary" className="min-h-10 px-3 text-xs" disabled={page >= totalPages} onClick={() => goToPage(page + 1)}>
                  Next <span aria-hidden="true">→</span>
                </Button>
              </nav>
            ) : null}
          </>
        ) : null}
      </div>

      <TermSheet term={selectedTerm} onClose={closeSheet} />
    </main>
  );
}
