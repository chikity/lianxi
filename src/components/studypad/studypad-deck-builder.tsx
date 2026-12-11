"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import {
  friendlyError,
  getJson,
  isUnauthorized,
  postJson,
} from "@/components/api";
import type {
  CreateCustomWordResponse,
  SearchResponse,
  StudyPadItem,
  StudyPadToggleResponse,
  WordSearchResult,
} from "@/components/api-types";
import { Button, Spinner } from "@/components/button";
import { tonesFromMarkedPinyin } from "@/components/pinyin-utils";
import { TonePinyin } from "@/components/study/tone-pinyin";

const HAN_CHARACTER = /\p{Script=Han}/u;

type SearchStatus = "idle" | "loading" | "ready" | "error";
type CustomStatus = "idle" | "saving" | "error" | "success";

type CustomForm = {
  simplified: string;
  pinyin: string;
  meaning: string;
};

const EMPTY_FORM: CustomForm = { simplified: "", pinyin: "", meaning: "" };

function hanziFromQuery(query: string): string {
  return Array.from(query)
    .filter((char) => HAN_CHARACTER.test(char))
    .slice(0, 4)
    .join("");
}

function pinyinFromQuery(query: string): string {
  if (HAN_CHARACTER.test(query)) return "";
  return /[a-zü]/i.test(query) ? query.trim() : "";
}

export function StudypadDeckBuilder({
  padWordIds,
  onRefresh,
}: {
  padWordIds: ReadonlySet<number>;
  onRefresh: () => Promise<void>;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [searchStatus, setSearchStatus] = useState<SearchStatus>("idle");
  const [results, setResults] = useState<WordSearchResult[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [inPadIds, setInPadIds] = useState<Set<number>>(
    () => new Set(padWordIds),
  );
  const [savingIds, setSavingIds] = useState<Set<number>>(() => new Set());
  const [actionError, setActionError] = useState<string | null>(null);

  const [customOpen, setCustomOpen] = useState(false);
  const [custom, setCustom] = useState<CustomForm>(EMPTY_FORM);
  const [customStatus, setCustomStatus] = useState<CustomStatus>("idle");
  const [customError, setCustomError] = useState<string | null>(null);
  const [customHint, setCustomHint] = useState<{
    wordId: number;
    message: string;
  } | null>(null);
  const [customSuccess, setCustomSuccess] = useState<string | null>(null);

  useEffect(() => {
    setInPadIds(new Set(padWordIds));
  }, [padWordIds]);

  const trimmedQuery = query.trim();

  async function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmedQuery || searchStatus === "loading") return;

    setSearchStatus("loading");
    setSearchError(null);
    setResults([]);
    setHasSearched(true);

    try {
      const params = new URLSearchParams({
        q: trimmedQuery,
        type: "word",
        page: "1",
      });
      const response = await getJson<SearchResponse>(
        `/api/search?${params.toString()}`,
      );
      setResults(
        response.results.filter(
          (result): result is WordSearchResult => "simplified" in result,
        ),
      );
      setSearchStatus("ready");
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }
      setSearchError(friendlyError(caughtError));
      setSearchStatus("error");
    }
  }

  async function toggleWord(termId: number): Promise<boolean> {
    if (savingIds.has(termId)) return false;
    setSavingIds((current) => new Set(current).add(termId));
    setActionError(null);

    try {
      const result = await postJson<StudyPadToggleResponse>("/api/studypad", {
        termId,
        termType: "word",
      });
      setInPadIds((current) => {
        const next = new Set(current);
        if (result.inPad) next.add(termId);
        else next.delete(termId);
        return next;
      });
      await onRefresh();
      return true;
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return false;
      }
      setActionError(friendlyError(caughtError));
      return false;
    } finally {
      setSavingIds((current) => {
        const next = new Set(current);
        next.delete(termId);
        return next;
      });
    }
  }

  function openCustomForm() {
    setCustomOpen(true);
    setCustomError(null);
    setCustomHint(null);
    setCustomSuccess(null);
    setCustom((current) => ({
      simplified: current.simplified || hanziFromQuery(trimmedQuery),
      pinyin: current.pinyin || pinyinFromQuery(trimmedQuery),
      meaning: current.meaning,
    }));
  }

  async function submitCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (customStatus === "saving") return;

    if (
      custom.simplified.trim().length === 0 ||
      custom.pinyin.trim().length === 0 ||
      custom.meaning.trim().length === 0
    ) {
      setCustomStatus("error");
      setCustomError("Fill in the hanzi, pinyin, and meaning.");
      return;
    }

    setCustomStatus("saving");
    setCustomError(null);
    setCustomHint(null);
    setCustomSuccess(null);

    try {
      const response = await fetch("/api/studypad/custom", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          simplified: custom.simplified.trim(),
          pinyin: custom.pinyin.trim(),
          meaning: custom.meaning.trim(),
        }),
      });

      const body = (await response.json().catch(() => null)) as
        | (CreateCustomWordResponse & {
            error?: string;
            hint?: string;
            wordId?: number;
          })
        | null;

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      if (response.status === 409) {
        setCustomStatus("error");
        setCustomError(body?.error ?? "That word already exists.");
        if (typeof body?.wordId === "number") {
          setCustomHint({
            wordId: body.wordId,
            message: body.hint ?? "Add the existing word instead.",
          });
        }
        return;
      }

      if (!response.ok || !body?.wordId) {
        throw new Error(body?.error ?? "Could not add that word.");
      }

      setInPadIds((current) => new Set(current).add(body.wordId));
      setCustomStatus("success");
      setCustomSuccess(
        `Added “${custom.simplified.trim()}” to your pad.`,
      );
      setCustom(EMPTY_FORM);
      setCustomOpen(false);
      await onRefresh();
    } catch (caughtError) {
      setCustomStatus("error");
      setCustomError(friendlyError(caughtError));
    }
  }

  async function addHintWord() {
    if (!customHint) return;
    const added = await toggleWord(customHint.wordId);
    if (added) {
      setCustomHint(null);
      setCustomError(null);
      setCustomStatus("idle");
    }
  }

  const resultCountLabel = useMemo(() => {
    if (!hasSearched) return null;
    return `${results.length} ${results.length === 1 ? "match" : "matches"}`;
  }, [hasSearched, results.length]);

  return (
    <section
      aria-label="Find words for your pad"
      className="mt-8 rounded-[20px_15px_23px_14px] border-2 border-plum bg-cream p-5 shadow-[5px_6px_0_var(--plum)] sm:p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-3xl font-normal text-plum">
            Add words to your pad
          </h2>
        </div>
        {resultCountLabel ? (
          <p className="text-[10px] font-extrabold uppercase tracking-wide text-plum-soft">
            {resultCountLabel}
          </p>
        ) : null}
      </div>

      <form onSubmit={submitSearch} className="mt-4">
        <label htmlFor="pad-search" className="sr-only">
          Search words to add to your pad
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="pad-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Try 中国, zhong1 guo2, or ‘bed’"
            autoComplete="off"
            spellCheck={false}
            className="h-12 min-w-0 flex-1 rounded-[13px_16px_12px_15px] border-2 border-plum bg-cream-light px-4 text-base font-semibold text-plum placeholder:font-normal placeholder:text-plum-soft/75 focus:bg-[var(--input-focus)]"
          />
          <Button
            type="submit"
            variant="accent"
            disabled={searchStatus === "loading" || trimmedQuery.length === 0}
          >
            {searchStatus === "loading" ? <Spinner /> : null}
            Search
          </Button>
        </div>
      </form>

      {searchStatus === "loading" ? (
        <p className="mt-4 flex items-center gap-2 text-sm font-bold text-plum">
          <Spinner /> Searching…
        </p>
      ) : null}

      {searchStatus === "error" ? (
        <p
          role="alert"
          className="mt-4 rounded-[12px_15px_11px_14px] border-2 border-danger bg-danger-soft px-4 py-3 text-sm font-bold leading-6 text-danger"
        >
          {searchError}
        </p>
      ) : null}

      {actionError ? (
        <p
          role="alert"
          className="mt-4 rounded-[12px_15px_11px_14px] border-2 border-danger bg-danger-soft px-4 py-3 text-sm font-bold leading-6 text-danger"
        >
          {actionError}
        </p>
      ) : null}

      {searchStatus === "ready" && results.length > 0 ? (
        <ul aria-label="Search results" className="mt-5 grid gap-3">
          {results.map((result) => {
            const inPad = inPadIds.has(result.id);
            const saving = savingIds.has(result.id);
            return (
              <li
                key={result.id}
                className="flex items-start gap-3 rounded-[13px_16px_12px_15px] border-2 border-plum/30 bg-cream-light px-3 py-3 shadow-[2px_3px_0_var(--plum)] sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="font-hanzi text-2xl font-medium leading-7 text-plum">
                      {result.simplified}
                    </p>
                    {result.ownWord ? (
                      <span className="rotate-2 rounded-[5px_7px_4px_6px] border-2 border-plum/35 bg-lilac px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-plum shadow-[1px_1px_0_var(--plum)]">
                        your word
                      </span>
                    ) : null}
                  </div>
                  <p className="font-display text-base leading-6 text-plum">
                    <TonePinyin
                      pinyinMarked={result.pinyinMarked}
                      tones={tonesFromMarkedPinyin(result.pinyinMarked)}
                    />
                  </p>
                  <p className="break-words text-xs font-semibold leading-5 text-plum-soft">
                    {result.definitions[0] ?? ""}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={
                    inPad
                      ? `Remove ${result.simplified} from pad`
                      : `Add ${result.simplified} to pad`
                  }
                  aria-pressed={inPad}
                  title={inPad ? "In your pad" : "Add to your pad"}
                  disabled={saving}
                  onClick={() => void toggleWord(result.id)}
                  className={`inline-flex size-12 shrink-0 items-center justify-center rounded-[48%_42%_46%_43%] border-2 border-plum text-xl font-extrabold shadow-[2px_2px_0_var(--plum)] transition-[transform,background-color] duration-150 hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none disabled:cursor-wait disabled:opacity-60 ${
                    inPad
                      ? "bg-pistachio text-plum"
                      : "bg-butter-light text-plum hover:bg-tangerine"
                  }`}
                >
                  {saving ? <Spinner className="size-4" /> : inPad ? "✓" : "+"}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {searchStatus === "ready" && results.length === 0 ? (
        <p className="mt-4 rounded-[13px_16px_12px_15px] border border-dashed border-plum/40 bg-butter-light/60 px-4 py-3 text-sm font-semibold leading-6 text-plum-soft">
          No direct match for “{trimmedQuery}”. You can still add it as your own
          word below.
        </p>
      ) : null}

      <div className="mt-4 border-t border-dashed border-plum/25 pt-4">
        {customSuccess ? (
          <p
            role="status"
            className="mb-3 -rotate-1 rounded-[12px_15px_11px_14px] border-2 border-plum bg-pistachio px-3 py-2 text-sm font-bold text-plum shadow-[3px_3px_0_var(--plum)]"
          >
            {customSuccess}
          </p>
        ) : null}

        {!customOpen ? (
          <button
            type="button"
            onClick={openCustomForm}
            className="text-sm font-extrabold text-plum underline decoration-tangerine decoration-2 underline-offset-4 hover:text-plum-soft"
          >
            Add it as your own word
          </button>
        ) : (
          <form
            onSubmit={submitCustom}
            aria-label="Create a custom word"
            className="rounded-[14px_18px_13px_16px] border-2 border-plum/30 bg-butter-light/45 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-xl font-normal text-plum">
                Add it as your own word
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCustomOpen(false);
                  setCustomError(null);
                  setCustomHint(null);
                }}
                className="text-xs font-bold text-plum-soft hover:text-plum"
              >
                Cancel
              </button>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-[7rem_1fr]">
              <label className="block text-xs font-extrabold text-plum">
                Hanzi
                <input
                  value={custom.simplified}
                  onChange={(event) =>
                    setCustom((current) => ({
                      ...current,
                      simplified: event.target.value,
                    }))
                  }
                  maxLength={4}
                  required
                  placeholder="猫咪"
                  className="mt-1 h-11 w-full rounded-[10px_13px_9px_12px] border-2 border-plum bg-cream-light px-3 font-hanzi text-lg text-plum placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-plum-soft/75 focus:bg-[var(--input-focus)]"
                />
              </label>
              <label className="block text-xs font-extrabold text-plum">
                Pinyin
                <input
                  value={custom.pinyin}
                  onChange={(event) =>
                    setCustom((current) => ({
                      ...current,
                      pinyin: event.target.value,
                    }))
                  }
                  required
                  placeholder="māo mī or mao1 mi1"
                  autoComplete="off"
                  spellCheck={false}
                  className="mt-1 h-11 w-full rounded-[10px_13px_9px_12px] border-2 border-plum bg-cream-light px-3 text-sm font-semibold text-plum placeholder:font-normal placeholder:text-plum-soft/75 focus:bg-[var(--input-focus)]"
                />
              </label>
              <label className="block text-xs font-extrabold text-plum sm:col-span-2">
                Meaning
                <input
                  value={custom.meaning}
                  onChange={(event) =>
                    setCustom((current) => ({
                      ...current,
                      meaning: event.target.value,
                    }))
                  }
                  required
                  placeholder="kitty; small cat"
                  className="mt-1 h-11 w-full rounded-[10px_13px_9px_12px] border-2 border-plum bg-cream-light px-3 text-sm font-semibold text-plum placeholder:font-normal placeholder:text-plum-soft/75 focus:bg-[var(--input-focus)]"
                />
              </label>
            </div>

            {customError ? (
              <p role="alert" className="mt-3 text-xs font-bold text-danger">
                {customError}
              </p>
            ) : null}

            {customHint ? (
              <p className="mt-2 text-xs font-semibold leading-5 text-plum-soft">
                {customHint.message}{" "}
                <button
                  type="button"
                  onClick={() => void addHintWord()}
                  className="font-extrabold text-plum underline decoration-tangerine decoration-2 underline-offset-2"
                >
                  Add the existing word
                </button>
              </p>
            ) : null}

            <div className="mt-3">
              <Button
                type="submit"
                variant="accent"
                disabled={customStatus === "saving"}
              >
                {customStatus === "saving" ? <Spinner /> : null}
                Add to my pad
              </Button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
