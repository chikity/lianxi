"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import {
  friendlyError,
  getJson,
  isUnauthorized,
} from "@/components/api";
import type { HanziSearchResult, SearchResponse } from "@/components/api-types";
import { Button, Spinner } from "@/components/button";
import { tonesFromMarkedPinyin } from "@/components/pinyin-utils";
import { TonePinyin } from "@/components/study/tone-pinyin";
import { WorksheetPrintView } from "@/components/worksheets/worksheet-print-view";
import type { WorksheetsResponse } from "@/components/worksheets/types";

const MAX_CHARS = 24;

type LoadStatus = "idle" | "loading" | "ready" | "error";
type SearchStatus = "idle" | "loading" | "ready" | "error";

export function WorksheetBuilder() {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [searchResults, setSearchResults] = useState<HanziSearchResult[]>([]);
  const [searchStatus, setSearchStatus] = useState<SearchStatus>("idle");
  const [worksheet, setWorksheet] = useState<WorksheetsResponse | null>(null);
  const [loadStatus, setLoadStatus] = useState<LoadStatus>("idle");
  const [dueLoading, setDueLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (selected.length === 0) {
      setWorksheet(null);
      setLoadStatus("idle");
      return;
    }

    let cancelled = false;
    setLoadStatus("loading");
    setError(null);

    const params = new URLSearchParams({ chars: selected.join(",") });
    getJson<WorksheetsResponse>(`/api/worksheets?${params.toString()}`)
      .then((result) => {
        if (cancelled) return;
        setWorksheet(result);
        setLoadStatus("ready");
      })
      .catch((caughtError: unknown) => {
        if (cancelled) return;
        if (isUnauthorized(caughtError)) {
          router.replace("/login");
          return;
        }
        setError(friendlyError(caughtError));
        setLoadStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, [selected, router]);

  async function runSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchInput.trim();
    if (!query || searchStatus === "loading") return;

    setSearchStatus("loading");
    setError(null);
    setNotice(null);

    try {
      const params = new URLSearchParams({
        q: query,
        type: "hanzi",
        page: "1",
      });
      const result = await getJson<SearchResponse>(
        `/api/search?${params.toString()}`,
      );
      const hanziResults = result.results.filter(
        (item): item is HanziSearchResult => "char" in item,
      );
      setSearchResults(hanziResults);
      setSearchStatus("ready");
      if (hanziResults.length === 0) {
        setNotice("No characters matched that search.");
      }
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }
      setError(friendlyError(caughtError));
      setSearchStatus("error");
    }
  }

  function addChar(char: string) {
    if (selected.includes(char)) return;
    if (selected.length >= MAX_CHARS) {
      setError(`A sheet can hold up to ${MAX_CHARS} characters.`);
      return;
    }
    setError(null);
    setNotice(null);
    setSelected([...selected, char]);
  }

  function removeChar(char: string) {
    setSelected(selected.filter((item) => item !== char));
  }

  async function loadDueChars() {
    if (dueLoading) return;

    setDueLoading(true);
    setError(null);
    setNotice(null);

    try {
      const result = await getJson<WorksheetsResponse>(
        "/api/worksheets?due=true",
      );
      if (result.chars.length === 0) {
        setNotice("No due characters right now — add a few from search.");
        return;
      }
      setSelected(result.chars.map((char) => char.char));
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }
      setError(friendlyError(caughtError));
    } finally {
      setDueLoading(false);
    }
  }

  const worksheetByChar = new Map(
    worksheet?.chars.map((char) => [char.char, char]) ?? [],
  );
  const canPrint = (worksheet?.chars.length ?? 0) > 0;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14 print:max-w-none print:px-0 print:py-0">
      <header className="relative max-w-2xl print:hidden">
        <h1 className="font-display text-[2.75rem] font-normal leading-[1.05] tracking-tight text-plum sm:text-5xl">
          Create a worksheet
        </h1>
        <p className="mt-4 text-sm font-semibold leading-6 text-plum-soft">
          Pick up to {MAX_CHARS} characters, then print a clean paper sheet with
          stroke order, tracing, and blank practice cells.
        </p>
      </header>

      <section
        aria-label="Choose characters"
        className="relative mt-8 rounded-[20px_15px_23px_14px] border-2 border-plum bg-cream p-5 shadow-[5px_6px_0_var(--plum)] print:hidden sm:p-6"
      >
        <span aria-hidden="true" className="absolute -top-3 right-10 h-6 w-20 rotate-2 border-x border-plum/10 bg-butter-light/85" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <form onSubmit={runSearch} className="min-w-0 flex-1">
            <label
              htmlFor="worksheet-search"
              className="block text-sm font-extrabold text-plum"
            >
              Find a character
            </label>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
              <input
                id="worksheet-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Try 一, shui, or water"
                autoComplete="off"
                spellCheck={false}
                className="h-13 min-w-0 flex-1 rounded-[13px_16px_12px_15px] border-2 border-plum bg-cream-light px-4 text-base font-semibold text-plum placeholder:text-sm placeholder:font-normal placeholder:text-plum-soft/75 focus:bg-[var(--input-focus)]"
              />
              <Button
                type="submit"
                variant="accent"
                disabled={!searchInput.trim() || searchStatus === "loading"}
              >
                {searchStatus === "loading" ? <Spinner /> : null}
                {searchStatus === "loading" ? "Searching…" : "Search"}
              </Button>
            </div>
          </form>

          <Button
            variant="secondary"
            onClick={() => void loadDueChars()}
            disabled={dueLoading}
          >
            {dueLoading ? <Spinner /> : null}
            My due characters
          </Button>
        </div>

        {searchStatus === "ready" && searchResults.length > 0 ? (
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {searchResults.map((result) => {
              const alreadyAdded = selected.includes(result.char);
              return (
                <li key={result.id}>
                  <button
                    type="button"
                    aria-label={`Add ${result.char} to worksheet`}
                    onClick={() => addChar(result.char)}
                    disabled={alreadyAdded || selected.length >= MAX_CHARS}
                    className="flex w-full items-center gap-3 rounded-[14px_18px_13px_16px] border-2 border-plum bg-cream-light p-4 text-left shadow-[2px_3px_0_var(--plum)] transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0"
                  >
                    <span className="font-hanzi text-3xl leading-none text-plum">
                      {result.char}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-base leading-6 text-plum">
                        <TonePinyin
                          pinyinMarked={result.pinyinMarked}
                          tones={tonesFromMarkedPinyin(result.pinyinMarked)}
                        />
                      </span>
                      <span className="mt-0.5 block break-words text-xs font-semibold leading-5 text-plum-soft">
                        {result.meanings.slice(0, 2).join(" · ")}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10px] font-extrabold uppercase tracking-wide text-plum-soft">
                      {alreadyAdded ? "Added" : "Add"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}

        <div className="mt-5 border-t-[1.5px] border-dashed border-plum/25 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-extrabold uppercase tracking-wide text-plum-soft">
              On this sheet · {selected.length}/{MAX_CHARS}
            </p>
            {selected.length > 0 ? (
              <button
                type="button"
                onClick={() => setSelected([])}
                className="text-xs font-extrabold text-plum underline decoration-tangerine decoration-2 underline-offset-4 hover:text-tangerine"
              >
                Clear sheet
              </button>
            ) : null}
          </div>

          {selected.length > 0 ? (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Selected characters">
              {selected.map((char) => {
                const detail = worksheetByChar.get(char);
                return (
                  <li key={char}>
                    <button
                      type="button"
                      aria-label={`Remove ${char}`}
                      onClick={() => removeChar(char)}
                      className="group inline-flex min-h-11 items-center gap-2 rounded-[10px_14px_9px_13px] border-2 border-plum bg-butter-light px-3 py-1.5 text-left shadow-[2px_2px_0_var(--plum)] transition-transform hover:-translate-y-0.5"
                    >
                      <span className="font-hanzi text-xl leading-none text-plum">
                        {char}
                      </span>
                      <span className="text-[10px] font-extrabold uppercase tracking-wide text-plum-soft">
                        {detail?.pinyin ?? "Remove"}
                      </span>
                      <span aria-hidden="true" className="text-sm font-black text-plum-soft group-hover:text-danger">
                        ×
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm font-semibold leading-6 text-plum-soft">
              Search for a character and tap it to start your sheet.
            </p>
          )}
        </div>

        {notice ? (
          <p role="status" className="mt-4 rounded-[12px_15px_11px_14px] border-2 border-plum/30 bg-butter-light/70 px-4 py-3 text-sm font-bold text-plum-soft">
            {notice}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="mt-4 rounded-[12px_15px_11px_14px] border-2 border-danger bg-danger-soft px-4 py-3 text-sm font-bold text-danger">
            {error}
          </p>
        ) : null}
      </section>

      <section
        aria-label="Worksheet preview"
        className="mt-8 print:mt-0"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div>
            <h2 className="font-display text-2xl font-normal text-plum">
              {worksheet?.chars.length
                ? `${worksheet.chars.length} ${worksheet.chars.length === 1 ? "character" : "characters"} ready`
                : "Your sheet will appear here"}
            </h2>
          </div>
          <Button
            variant="accent"
            onClick={() => window.print()}
            disabled={!canPrint}
          >
            Print worksheet
          </Button>
        </div>

        {loadStatus === "loading" ? (
          <div className="flex min-h-40 items-center justify-center rounded-[18px_14px_21px_15px] border-2 border-dashed border-plum bg-cream/70 print:hidden">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-plum-soft">
              <Spinner /> Loading worksheet…
            </span>
          </div>
        ) : null}

        {loadStatus === "error" ? (
          <div
            role="alert"
            className="rounded-[18px_14px_21px_15px] border-2 border-danger bg-danger-soft p-6 text-sm font-bold text-danger print:hidden"
          >
            {error ?? "We couldn’t build that sheet. Please try again."}
          </div>
        ) : null}

        {loadStatus === "ready" && worksheet ? (
          <>
            {worksheet.note ? (
              <p className="mb-4 rounded-lg border border-plum/25 bg-butter-light px-3 py-2 text-xs font-bold text-plum print:hidden">
                {worksheet.note}
              </p>
            ) : null}
            {worksheet.chars.length > 0 ? (
              <WorksheetPrintView chars={worksheet.chars} />
            ) : (
              <div className="rounded-[18px_14px_21px_15px] border-2 border-dashed border-plum bg-cream/70 p-8 text-center print:hidden">
                <p className="font-display text-2xl text-plum">
                  No printable characters yet.
                </p>
                <p className="mt-2 text-sm font-semibold text-plum-soft">
                  Add a character from search or pull your due characters.
                </p>
              </div>
            )}
          </>
        ) : null}

        {loadStatus === "idle" ? (
          <div className="rounded-[18px_14px_21px_15px] border-2 border-dashed border-plum bg-cream/70 p-8 text-center print:hidden">
            <span aria-hidden="true" className="font-display text-4xl text-tangerine">
              ✳
            </span>
            <p className="mt-2 font-display text-2xl text-plum">
              A blank page, waiting for a character.
            </p>
            <p className="mt-2 text-sm font-semibold text-plum-soft">
              Add one to see stroke order and practice cells.
            </p>
          </div>
        ) : null}
      </section>
    </main>
  );
}
