"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  friendlyError,
  getJson,
  isUnauthorized,
  postJson,
} from "@/components/api";
import { Button, Spinner } from "@/components/button";
import type {
  AudioTriageResponse,
  AudioTriageRow,
  AudioTriageVerdict,
} from "@/components/audio-triage/types";

const LEVELS = [1, 2, 3];
const FILTERS = ["all", "untriaged", "fail", "pass"] as const;
type Filter = (typeof FILTERS)[number];
const BATCH_SIZE = 100;

function matchesFilter(row: AudioTriageRow, which: Filter): boolean {
  if (which === "all") return true;
  if (which === "untriaged") return row.verdict === null;
  return row.verdict === which;
}

function batchRows(rows: AudioTriageRow[], batchIndex: number): AudioTriageRow[] {
  return rows.slice(
    batchIndex * BATCH_SIZE,
    (batchIndex + 1) * BATCH_SIZE,
  );
}

function batchStats(rows: AudioTriageRow[]) {
  return {
    triaged: rows.filter((row) => row.verdict !== null).length,
    pass: rows.filter((row) => row.verdict === "pass").length,
    fail: rows.filter((row) => row.verdict === "fail").length,
    triagers: [
      ...new Set(
        rows
          .map((row) => row.triagedBy)
          .filter((name): name is string => Boolean(name)),
      ),
    ],
  };
}

function tally(rows: AudioTriageRow[]) {
  return {
    pass: rows.filter((row) => row.verdict === "pass").length,
    fail: rows.filter((row) => row.verdict === "fail").length,
    untriaged: rows.filter((row) => row.verdict === null).length,
    total: rows.length,
  };
}

const FAILURE_REASONS = [
  "noise artifact",
  "wrong tone/pronunciation",
  "too fast",
  "too slow",
  "abrupt end",
  "truncated",
  "other",
];

function VoiceBadge({ row }: { row: AudioTriageRow }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-plum/30 bg-cream px-2 py-0.5 text-[10px] font-extrabold text-plum">
      <span aria-hidden="true">{row.voice === "female" ? "♀" : "♂"}</span>
      {row.voice === "female" ? "female" : "male"}
    </span>
  );
}

function RowAudio({
  row,
  onPlayFocus,
}: {
  row: AudioTriageRow;
  onPlayFocus?: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playbackError, setPlaybackError] = useState(false);

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        aria-label={`Play ${row.simplified}`}
        onClick={() => {
          onPlayFocus?.();
          const audio = audioRef.current;
          if (!audio) return;
          setPlaybackError(false);
          audio.currentTime = 0;
          void audio.play().catch(() => setPlaybackError(true));
        }}
        className="inline-flex size-12 items-center justify-center rounded-full border-2 border-plum bg-cream text-plum shadow-[1px_2px_0_var(--plum)] transition-transform hover:-translate-y-px md:size-8"
      >
        <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
          <path d="M4 8h3l4-3v10l-4-3H4V8Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5" />
          <path d="M14 7.5c1.3 1.4 1.3 3.6 0 5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
        </svg>
      </button>
      <audio
        ref={audioRef}
        id={`triage-audio-${row.wordId}`}
        preload="none"
        src={`/audio/${row.file}?v=${row.attempt}-${encodeURIComponent(row.updatedAt)}`}
        className="hidden"
      />
      {playbackError ? (
        <span role="alert" className="text-[10px] font-bold text-danger">
          playback failed
        </span>
      ) : null}
    </span>
  );
}

export function TriageTable() {
  const router = useRouter();
  const [level, setLevel] = useState(1);
  const [data, setData] = useState<AudioTriageResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [activeBatch, setActiveBatch] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  /**
   * The visible list is a WORKING SET: membership is captured when the level
   * loads or the filter changes, so marking a verdict updates the row's
   * badge in place instead of yanking the list under the user (the rows at
   * their eye's position used to become unrelated words mid-click). The
   * Refresh control re-collapses the set to the current filter.
   */
  const [workingIds, setWorkingIds] = useState<number[] | null>(null);
  /**
   * Draft fail panel state, KEYED to the row it belongs to. A single shared
   * draft let one row's chips/comment leak into another row's save (found by
   * the user: "records seem to mix up"); every read and write now guards the
   * word id, and the panel renders only its own row's draft.
   */
  const [draft, setDraft] = useState<{
    wordId: number;
    reasons: string[];
    comment: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /**
   * Keyboard focus for fast triage: the index into the working set that
   * arrows/J-K move (auto-playing the row), with a tangerine bar marking it.
   */
  const [focusIndex, setFocusIndex] = useState(0);
  const focusIndexRef = useRef(0);
  const visibleRef = useRef<AudioTriageRow[]>([]);
  const keyHandlersRef = useRef<{
    saveVerdict: typeof saveVerdict;
    openFailPanel: typeof openFailPanel;
  } | null>(null);

  const load = useCallback(
    async (nextLevel: number): Promise<AudioTriageResponse | null> => {
      setStatus("loading");
      setError(null);
      try {
        const result = await getJson<AudioTriageResponse>(
          `/api/audio-triage?level=${nextLevel}`,
        );
        setData(result);
        setStatus("ready");
        return result;
      } catch (caughtError) {
        if (isUnauthorized(caughtError)) {
          router.replace("/login");
          return null;
        }
        setError(friendlyError(caughtError));
        setStatus("error");
        return null;
      }
    },
    [router],
  );

  /** Capture the working set: the row ids that match a filter right now. */
  const captureWorkingSet = useCallback(
    (source: AudioTriageRow[], which: Filter) => {
      setWorkingIds(
        source
          .filter((row) => matchesFilter(row, which))
          .map((row) => row.wordId),
      );
      setFocusIndex(0);
      focusIndexRef.current = 0;
    },
    [],
  );

  useEffect(() => {
    void load(level).then((result) => {
      if (result) {
        captureWorkingSet(
          result.rows.filter((row) => !row.locked),
          filter,
        );
      }
    });
    // `filter` is read at capture time only (level load / initial mount);
    // filter clicks capture separately without refetching.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, load, captureWorkingSet]);

  function changeLevel(next: number) {
    setLevel(next);
    setFilter("all");
    setActiveBatch(null);
    setExpandedId(null);
    setDraft(null);
    setWorkingIds(null);
    setNotice(null);
    setData(null);
  }

  function openFailPanel(row: AudioTriageRow) {
    setExpandedId(row.wordId);
    setDraft({
      wordId: row.wordId,
      reasons: row.reasons,
      comment: row.comment ?? "",
    });
    setNotice(null);
  }

  async function saveVerdict(
    row: AudioTriageRow,
    verdict: AudioTriageVerdict,
  ) {
    if (busyId !== null) return;
    setBusyId(row.wordId);
    setError(null);
    try {
      const failDraft =
        verdict === "fail"
          ? draft?.wordId === row.wordId
            ? draft
            : {
                wordId: row.wordId,
                reasons: row.reasons,
                comment: row.comment ?? "",
              }
          : null;
      const result = await postJson<{
        ok: boolean;
        row: AudioTriageRow;
        manifestIncluded: boolean;
      }>("/api/audio-triage", {
        wordId: row.wordId,
        verdict,
        ...(verdict === "fail" && failDraft
          ? { reasons: failDraft.reasons, comment: failDraft.comment }
          : {}),
      });
      // Patch the one row in place — no refetch, so the list never moves
      // under the user (the POST returns the authoritative row).
      setData((current) => {
        if (!current) return current;
        const nextRows = current.rows.map((existing) =>
          existing.wordId === result.row.wordId ? result.row : existing,
        );
        return { ...current, rows: nextRows, counts: tally(nextRows) };
      });
      setExpandedId(null);
      setDraft(null);
      setNotice(
        verdict === "pass"
          ? `${row.simplified} passed and returned to the served manifest.`
          : `${row.simplified} marked failed and removed from the manifest.`,
      );
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }
      setError(friendlyError(caughtError));
    } finally {
      setBusyId(null);
    }
  }

  const allRows = data?.rows ?? [];
  const activeRows = allRows.filter((row) => !row.locked);
  const lockedCount = allRows.length - activeRows.length;
  const batches = Array.from(
    { length: Math.ceil(allRows.length / BATCH_SIZE) },
    (_, index) => batchRows(allRows, index),
  );
  const activeBatches = batches.map((batch) =>
    batch.filter((row) => !row.locked),
  );
  const activeBatchRows =
    activeBatch === null ? null : activeBatches[activeBatch] ?? [];
  const activeBatchStats = batchStats(activeBatchRows ?? []);

  function toggleBatch(index: number) {
    if ((activeBatches[index]?.length ?? 0) === 0) return;
    const next = activeBatch === index ? null : index;
    setActiveBatch(next);
    setExpandedId(null);
    setDraft(null);
    captureWorkingSet(
      next === null ? activeRows : activeBatches[next] ?? [],
      filter,
    );
  }

  const rowsById = new Map(activeRows.map((row) => [row.wordId, row]));
  const visibleRows =
    workingIds === null
      ? activeRows
      : workingIds.flatMap((id) => {
          const row = rowsById.get(id);
          return row ? [row] : [];
        });
  visibleRef.current = visibleRows;
  // Bound-callback registry so the keydown listener (registered once) always
  // sees the latest closures without re-registering every render.
  keyHandlersRef.current = { saveVerdict, openFailPanel };

  const focusedRow = visibleRows[Math.min(focusIndex, visibleRows.length - 1)];

  function moveFocus(step: number, play: boolean) {
    const total = visibleRef.current.length;
    if (total === 0) return;
    const next = Math.max(
      0,
      Math.min(focusIndexRef.current + step, total - 1),
    );
    focusIndexRef.current = next;
    setFocusIndex(next);
    const row = visibleRef.current[next];
    document
      .querySelector(`tr[data-word="${CSS.escape(row.simplified)}"]`)
      ?.scrollIntoView({ block: "nearest" });
    if (play) playRow(row.wordId);
  }

  function playRow(wordId: number) {
    const el = document.getElementById(
      `triage-audio-${wordId}`,
    ) as HTMLAudioElement | null;
    if (!el) return;
    el.currentTime = 0;
    void el.play().catch(() => {});
  }

  /** Clicking a row's play button moves the keyboard focus to that row. */
  function focusRow(wordId: number) {
    const idx = visibleRows.findIndex((row) => row.wordId === wordId);
    if (idx >= 0) {
      focusIndexRef.current = idx;
      setFocusIndex(idx);
    }
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const handlers = keyHandlersRef.current;
      if (!handlers) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      const rowsNow = visibleRef.current;
      if (rowsNow.length === 0) return;
      const idx = focusIndexRef.current;
      const row = rowsNow[Math.min(idx, rowsNow.length - 1)];
      if (!row) return;

      const digit = Number(event.key);
      if (digit >= 1 && digit <= FAILURE_REASONS.length) {
        if (expandedId !== null) {
          event.preventDefault();
          const reason = FAILURE_REASONS[digit - 1];
          setDraft((current) => {
            if (!current || current.wordId !== expandedId) return current;
            return current.reasons.includes(reason)
              ? {
                  ...current,
                  reasons: current.reasons.filter((item) => item !== reason),
                }
              : { ...current, reasons: [...current.reasons, reason] };
          });
        }
        return;
      }

      switch (event.key) {
        case "ArrowDown":
        case "s":
          event.preventDefault();
          moveFocus(1, true);
          return;
        case "ArrowUp":
        case "w":
          event.preventDefault();
          moveFocus(-1, true);
          return;
        case " ":
          event.preventDefault();
          playRow(row.wordId);
          return;
        case "d": {
          event.preventDefault();
          void handlers.saveVerdict(row, "pass");
          moveFocus(1, true);
          return;
        }
        case "a": {
          // Instant fail — no reason panel. Existing reasons (if any) carry,
          // same as the panel's pre-seed; F opens the panel for chips.
          event.preventDefault();
          void handlers.saveVerdict(row, "fail");
          moveFocus(1, true);
          return;
        }
        case "f": {
          event.preventDefault();
          handlers.openFailPanel(row);
          return;
        }
        case "Enter": {
          if (expandedId === row.wordId) {
            event.preventDefault();
            void handlers.saveVerdict(row, "fail");
            moveFocus(1, true);
          }
          return;
        }
        case "Escape": {
          if (expandedId !== null) {
            event.preventDefault();
            setExpandedId(null);
            setDraft(null);
          }
          return;
        }
        default:
          return;
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expandedId]);
  const counts = tally(activeRows);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-2 sm:px-6 sm:py-12">
      <header className="max-w-2xl">
        <p className="hidden font-note text-xs font-semibold text-plum sm:block">
          INTERNAL AUDIO QA
        </p>
        <h1 className="font-display text-2xl font-normal leading-none text-plum sm:mt-1 sm:text-4xl">
          Audio triage
        </h1>
        <p className="mt-1.5 text-xs font-semibold leading-4 text-plum-soft sm:mt-3 sm:text-sm sm:leading-6">
          Tap the speaker to listen. Tap Pass if it sounds right, Fail if it
          sounds wrong.
        </p>
      </header>

      <section className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[14px_18px_13px_16px] border-2 border-plum bg-cream p-2 shadow-[3px_4px_0_var(--plum)] sm:mt-6 sm:items-end sm:gap-4 sm:p-4">
        <div className="flex items-center gap-2 sm:block">
          <p className="hidden text-[10px] font-extrabold uppercase tracking-wide text-plum-soft sm:block">
            Level
          </p>
          <div
            className="flex gap-1.5 sm:mt-1"
            role="group"
            aria-label="Audio level"
          >
            {LEVELS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={level === value}
                onClick={() => changeLevel(value)}
                className={`min-h-8 rounded-full border-2 border-plum px-2 text-xs font-extrabold sm:px-3 ${
                  level === value
                    ? "bg-tangerine text-plum"
                    : "bg-butter-light text-plum-soft"
                }`}
              >
                HSK {value}
              </button>
            ))}
          </div>
        </div>

        <div
          aria-live="polite"
          className="text-[11px] font-extrabold leading-4 text-plum sm:text-sm"
        >
          <span className="sm:hidden">
            {counts.pass} pass · {counts.fail} fail
            <br />
            {counts.untriaged} untriaged of {counts.total} · {lockedCount}{" "}
            locked
          </span>
          <span className="hidden sm:inline">
            {counts.pass} pass · {counts.fail} fail · {counts.untriaged}{" "}
            untriaged
            <span className="font-bold text-plum-soft">
              {" "}
              of {counts.total}
            </span>
            <span className="font-bold text-plum-soft">
              {" "}
              · {lockedCount} locked
            </span>
          </span>
        </div>
      </section>

      {notice ? (
        <p
          role="status"
          className="mt-4 rounded-[10px_13px_9px_12px] border-2 border-plum/30 bg-pistachio/70 px-3 py-2 text-sm font-bold text-plum"
        >
          {notice}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-[10px_13px_9px_12px] border-2 border-danger bg-danger-soft px-3 py-2 text-sm font-bold text-danger"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-1.5 sm:mt-5 sm:gap-2">
        {FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => {
              setFilter(value);
              captureWorkingSet(
                activeBatch === null
                  ? activeRows
                  : activeBatches[activeBatch] ?? [],
                value,
              );
            }}
            className={`min-h-10 rounded-full border-2 border-plum px-2 text-sm font-extrabold capitalize sm:px-3 md:min-h-8 md:text-xs ${
              filter === value
                ? "bg-plum text-cream"
                : "bg-cream text-plum hover:bg-butter-light"
            }`}
          >
            {value}
          </button>
        ))}
        <button
          type="button"
          onClick={() =>
            captureWorkingSet(
              activeBatch === null
                ? activeRows
                : activeBatches[activeBatch] ?? [],
              filter,
            )
          }
          className="min-h-10 rounded-full border-2 border-plum/40 bg-cream px-2 text-sm font-extrabold text-plum hover:bg-butter-light sm:px-3 md:min-h-8 md:text-xs"
        >
          Refresh
        </button>
        <span className="ml-auto hidden text-xs font-bold text-plum-soft md:inline">
          showing {visibleRows.length}
        </span>
      </div>

      {batches.length > 0 ? (
        <div
          role="group"
          aria-label="Batches"
          className="mt-1.5 flex flex-wrap items-center gap-1.5 md:mt-3"
        >
          <span className="block w-full text-[10px] font-extrabold uppercase tracking-wide text-plum-soft md:inline md:w-auto">
            Batches
          </span>
          <div className="flex w-full gap-1.5 overflow-x-auto pb-1 md:contents">
            {batches.map((_, index) => {
              const batch = activeBatches[index] ?? [];
              const stats = batchStats(batch);
              const active = activeBatch === index;
              if (batch.length === 0) {
                return (
                  <button
                    key={index}
                    type="button"
                    data-testid="batch-chip"
                    disabled
                    className="min-h-10 shrink-0 cursor-not-allowed whitespace-nowrap rounded-full border-2 border-plum/30 bg-cream/60 px-2.5 text-sm font-extrabold text-plum-soft opacity-70 md:min-h-8 md:px-3 md:text-xs"
                  >
                    Batch {index + 1} · ✓ done
                  </button>
                );
              }
              return (
                <button
                  key={index}
                  type="button"
                  data-testid="batch-chip"
                  aria-pressed={active}
                  onClick={() => toggleBatch(index)}
                  className={`min-h-10 shrink-0 whitespace-nowrap rounded-full border-2 border-plum px-2.5 text-sm font-extrabold md:min-h-8 md:px-3 md:text-xs ${
                    active
                      ? "bg-plum text-cream"
                      : "bg-cream text-plum hover:bg-butter-light"
                  }`}
                >
                  Batch {index + 1} · {stats.triaged}/{batch.length}
                  {stats.fail > 0
                    ? ` · ${stats.fail} ${stats.fail === 1 ? "fail" : "fails"}`
                    : ""}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {activeBatch !== null && activeBatchRows && activeBatchStats ? (
        <p
          data-testid="batch-summary"
          className="mt-2 text-xs font-extrabold leading-5 text-plum"
        >
          Batch {activeBatch + 1} of {batches.length} ·{" "}
          {activeBatchStats.triaged} / {activeBatchRows.length} triaged ·{" "}
          {activeBatchStats.pass} pass · {activeBatchStats.fail} fail
          {activeBatchStats.triagers.length > 0
            ? ` · by ${activeBatchStats.triagers.join(", ")}`
            : ""}
        </p>
      ) : null}

      <p className="mt-3 hidden text-xs font-semibold leading-5 text-plum-soft md:block">
        Keyboard: W/S move (plays the row) · D pass · A fail · Space replay · F
        fail with reasons · 1–7 chips · Enter save · Esc cancel
      </p>

      {status === "loading" ? (
        <p className="mt-8 flex items-center gap-2 text-sm font-bold text-plum-soft">
          <Spinner /> Loading triage rows…
        </p>
      ) : null}

      {status === "ready" && allRows.length === 0 ? (
        <div className="mt-8 rounded-[14px_18px_13px_16px] border-2 border-dashed border-plum bg-cream/60 p-10 text-center">
          <p className="font-display text-2xl text-plum">
            No audio generated yet for HSK {level}.
          </p>
          <p className="mt-2 text-sm font-semibold text-plum-soft">
            Pick level 1 to triage the 505-word batch.
          </p>
        </div>
      ) : null}

      {status === "ready" &&
      allRows.length > 0 &&
      activeRows.length === 0 ? (
        <div
          data-testid="all-caught-up"
          className="mt-6 rounded-[14px_18px_13px_16px] border-2 border-dashed border-plum bg-cream/60 p-8 text-center"
        >
          <p className="font-display text-2xl text-plum">
            All caught up — {lockedCount} words locked in.
          </p>
          <p className="mt-2 text-sm font-semibold leading-6 text-plum-soft">
            Run the next round (<code>npm run audio:next-round</code>) to
            regenerate the fails.
          </p>
        </div>
      ) : null}

      {status === "ready" && activeRows.length > 0 ? (
        <div className="mt-1 max-h-[70vh] overflow-auto rounded-[12px_16px_11px_15px] border-2 border-plum bg-cream-light pb-[calc(5rem_+_env(safe-area-inset-bottom))] md:mt-4 md:pb-0">
          <table className="block w-full border-collapse text-left text-sm md:table md:min-w-[760px]">
            <thead className="hidden bg-butter-light md:sticky md:top-0 md:z-10 md:table-header-group">
              <tr className="border-b-2 border-plum text-[10px] uppercase tracking-wide text-plum-soft">
                <th className="px-3 py-2">Word</th>
                <th className="px-3 py-2">Pinyin</th>
                <th className="px-3 py-2">Voice</th>
                <th className="px-3 py-2">Audio</th>
                <th className="px-3 py-2">State</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group">
              {visibleRows.map((row) => {
                const isExpanded = expandedId === row.wordId;
                const busy = busyId === row.wordId;
                return (
                  <TriageRow
                    key={row.wordId}
                    row={row}
                    isExpanded={isExpanded}
                    isFocused={focusedRow?.wordId === row.wordId}
                    busy={busy}
                    onPlayFocus={() => focusRow(row.wordId)}
                    draft={
                      isExpanded && draft?.wordId === row.wordId ? draft : null
                    }
                    onToggleReason={(reason) =>
                      setDraft((current) => {
                        if (!current) return current;
                        return current.reasons.includes(reason)
                          ? {
                              ...current,
                              reasons: current.reasons.filter(
                                (item) => item !== reason,
                              ),
                            }
                          : { ...current, reasons: [...current.reasons, reason] };
                      })
                    }
                    onComment={(value) =>
                      setDraft((current) =>
                        current ? { ...current, comment: value } : current,
                      )
                    }
                    onOpenFail={() => {
                      // Phones: Fail marks directly — no reason panel.
                      // Desktop: the panel opens for optional chips (F key too).
                      const isPhone =
                        typeof window !== "undefined" &&
                        window.matchMedia("(max-width: 767px)").matches;
                      if (isPhone) {
                        void saveVerdict(row, "fail");
                      } else {
                        openFailPanel(row);
                      }
                    }}
                    onCancelFail={() => {
                      setExpandedId(null);
                      setDraft(null);
                    }}
                    onSaveFail={() => void saveVerdict(row, "fail")}
                    onPass={() => void saveVerdict(row, "pass")}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </main>
  );
}

function TriageRow({
  row,
  isExpanded,
  isFocused,
  busy,
  draft,
  onToggleReason,
  onComment,
  onOpenFail,
  onCancelFail,
  onSaveFail,
  onPass,
  onPlayFocus,
}: {
  row: AudioTriageRow;
  isExpanded: boolean;
  isFocused: boolean;
  busy: boolean;
  draft: { wordId: number; reasons: string[]; comment: string } | null;
  onToggleReason: (reason: string) => void;
  onComment: (value: string) => void;
  onOpenFail: () => void;
  onCancelFail: () => void;
  onSaveFail: () => void;
  onPass: () => void;
  onPlayFocus: () => void;
}) {
  const pendingRecheck = row.verdict === null && row.attempt > 1;
  const previous =
    pendingRecheck && (row.reasons.length > 0 || Boolean(row.comment));
  const tint = pendingRecheck
    ? "bg-butter-light/60"
    : row.verdict === "pass"
      ? "bg-pistachio/40"
      : row.verdict === "fail"
        ? "bg-pink/40"
        : "";

  return (
    <>
      <tr
        data-testid="triage-row"
        data-word={row.simplified}
        className={`triage-row-card grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 border-b border-plum/15 p-3 align-top md:table-row md:p-0 ${tint} ${
          isFocused ? "shadow-[inset_5px_0_0_var(--tangerine)]" : ""
        }`}
      >
        <td className="block min-w-0 md:table-cell md:px-3 md:py-2">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-hanzi text-4xl leading-none text-plum md:text-2xl">
              {row.simplified}
            </span>
            <span className="hidden text-[10px] font-bold text-plum-soft md:inline">
              #{row.wordId} · attempt {row.attempt}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-plum/80 md:hidden">
            <span>{row.pinyinMarked}</span>
            <span
              className="inline-flex items-center gap-0.5"
              aria-label={`${row.voice} voice`}
            >
              <span aria-hidden="true">
                {row.voice === "female" ? "♀" : "♂"}
              </span>
              <span>{row.voice}</span>
            </span>
            {row.triagedBy ? <span>by {row.triagedBy}</span> : null}
          </div>
        </td>
        <td className="hidden font-semibold text-plum md:table-cell md:px-3 md:py-2">
          {row.pinyinMarked}
        </td>
        <td className="hidden md:table-cell md:px-3 md:py-2">
          <VoiceBadge row={row} />
        </td>
        <td className="block md:table-cell md:px-3 md:py-2">
          <div className="flex justify-end md:justify-start">
            <RowAudio row={row} onPlayFocus={onPlayFocus} />
          </div>
        </td>
        <td className="hidden md:table-cell md:px-3 md:py-2">
          {row.verdict === "pass" ? (
            <span className="rounded-full border-2 border-plum bg-pistachio px-2 py-0.5 text-[10px] font-extrabold text-plum">
              PASS
            </span>
          ) : row.verdict === "fail" ? (
            <span className="rounded-full border-2 border-plum bg-danger-soft px-2 py-0.5 text-[10px] font-extrabold text-danger">
              FAIL
            </span>
          ) : (
            <span className="rounded-full border border-plum/30 bg-butter-light px-2 py-0.5 text-[10px] font-extrabold text-plum-soft">
              UNTRIAGED
            </span>
          )}
          {row.triagedBy ? (
            <p className="mt-1 text-[10px] font-semibold text-plum-soft">
              by {row.triagedBy}
            </p>
          ) : null}
          {previous ? (
            <p className="mt-1 max-w-[16rem] text-[10px] font-semibold leading-4 text-plum-soft/75">
              previous attempt:{" "}
              {row.reasons.length > 0 ? row.reasons.join(", ") : null}
              {row.reasons.length > 0 && row.comment ? " · " : null}
              {row.comment ?? null}
            </p>
          ) : null}
          {row.verdict === null && !row.inManifest ? (
            <p className="mt-1 text-[10px] font-bold text-danger">
              not in served manifest
            </p>
          ) : null}
        </td>
        <td className="col-span-2 block md:table-cell md:px-3 md:py-2">
          <div className="grid grid-cols-2 gap-3 md:flex md:flex-wrap md:justify-end md:gap-1.5">
            <button
              type="button"
              aria-label={`Pass ${row.simplified}`}
              disabled={busy}
              onClick={onPass}
              className="min-h-12 w-full rounded-full border-2 border-plum bg-pistachio px-3 text-sm font-extrabold text-plum disabled:opacity-50 md:min-h-8 md:w-auto md:px-2.5 md:text-[10px]"
            >
              {busy ? "…" : "Pass"}
            </button>
            <button
              type="button"
              aria-label={`Fail ${row.simplified}`}
              disabled={busy}
              onClick={onOpenFail}
              className="min-h-12 w-full rounded-full border-2 border-plum bg-danger-soft px-3 text-sm font-extrabold text-danger disabled:opacity-50 md:min-h-8 md:w-auto md:px-2.5 md:text-[10px]"
            >
              Fail
            </button>
          </div>
          {previous ? (
            <p className="mt-2 break-words text-[10px] font-semibold leading-4 text-plum-soft/75 md:hidden">
              previous attempt:{" "}
              {row.reasons.length > 0 ? row.reasons.join(", ") : null}
              {row.reasons.length > 0 && row.comment ? " · " : null}
              {row.comment ?? null}
            </p>
          ) : null}
          {row.verdict === null && !row.inManifest ? (
            <p className="mt-1 text-[10px] font-bold text-danger md:hidden">
              not in served manifest
            </p>
          ) : null}
        </td>
      </tr>
      {isExpanded ? (
        <tr className="block border-b border-plum/20 bg-butter-light/60 md:table-row">
          <td
            colSpan={6}
            className="block px-3 pb-3 pt-0 md:table-cell md:px-4 md:py-4"
          >
            <div className="rounded-[10px_14px_9px_13px] border-2 border-plum/50 bg-cream p-3">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-plum-soft">
                Why did it fail? (optional — chips are the useful signal)
              </p>
              {row.reasons.length > 0 || row.comment ? (
                <p className="mt-1 text-[10px] font-semibold leading-4 text-plum-soft/75">
                  Carried from your last verdict on this word:{" "}
                  {row.reasons.length > 0 ? row.reasons.join(", ") : null}
                  {row.reasons.length > 0 && row.comment ? " · " : null}
                  {row.comment ?? null}
                </p>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {FAILURE_REASONS.map((reason) => {
                  const selected = draft?.reasons.includes(reason) ?? false;
                  return (
                    <button
                      key={reason}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onToggleReason(reason)}
                      className={`min-h-9 rounded-full border-2 border-plum px-2.5 text-[10px] font-extrabold md:min-h-7 ${
                        selected
                          ? "bg-tangerine text-plum"
                          : "bg-cream-light text-plum-soft"
                      }`}
                    >
                      {reason}
                    </button>
                  );
                })}
              </div>
              <label
                htmlFor={`triage-comment-${row.wordId}`}
                className="mt-3 block text-[11px] font-extrabold text-plum-soft"
              >
                Comment (optional)
              </label>
              <textarea
                id={`triage-comment-${row.wordId}`}
                value={draft?.comment ?? ""}
                onChange={(event) => onComment(event.target.value)}
                rows={2}
                maxLength={2000}
                placeholder="e.g. hiss at 0.3 s"
                className="mt-1 w-full rounded-[8px_11px_7px_10px] border-2 border-plum bg-cream-light px-3 py-2 text-sm font-semibold text-plum"
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="accent"
                  className="min-h-11 flex-1 md:flex-none"
                  onClick={onSaveFail}
                  disabled={busy}
                >
                  {busy ? <Spinner /> : null}
                  Save fail
                </Button>
                <Button
                  variant="secondary"
                  className="min-h-11 flex-1 md:flex-none"
                  onClick={onCancelFail}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}
