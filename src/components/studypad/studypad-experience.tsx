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
  CreateStudyPadScheduleResponse,
  StudyPadItem,
  StudyPadResponse,
  StudyPadToggleResponse,
} from "@/components/api-types";
import { Button, Spinner, buttonStyles } from "@/components/button";
import { StudypadDeckBuilder } from "@/components/studypad/studypad-deck-builder";

export function StudypadExperience() {
  const router = useRouter();
  const [items, setItems] = useState<StudyPadItem[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [createdName, setCreatedName] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus("loading");
    setError(null);

    try {
      const data = await getJson<StudyPadResponse>("/api/studypad");
      setItems(data.items);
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

  const refreshPad = useCallback(async () => {
    const data = await getJson<StudyPadResponse>("/api/studypad");
    setItems(data.items);
  }, []);

  const wordItems = items.filter((item) => item.termType === "word");
  const hanziItems = items.filter((item) => item.termType === "hanzi");

  async function removeItem(item: StudyPadItem) {
    setActionError(null);
    try {
      await postJson<StudyPadToggleResponse>("/api/studypad", {
        termId: item.termId,
        termType: item.termType,
      });
      setItems((current) =>
        current.filter(
          (entry) =>
            !(
              entry.termType === item.termType && entry.termId === item.termId
            ),
        ),
      );
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }
      setActionError(friendlyError(caughtError));
    }
  }

  async function makePile() {
    if (isCreating || wordItems.length === 0) return;
    setIsCreating(true);
    setActionError(null);
    setCreatedName(null);

    try {
      const created = await postJson<CreateStudyPadScheduleResponse>(
        "/api/studypad/schedule",
      );
      setCreatedName(created.name);
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }
      setActionError(friendlyError(caughtError));
    } finally {
      setIsCreating(false);
    }
  }

  async function clearPad() {
    if (!window.confirm("Clear every card from your pad?")) return;
    setActionError(null);

    try {
      const response = await fetch("/api/studypad", {
        method: "DELETE",
        headers: { Accept: "application/json" },
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) throw new Error("Could not clear the pad.");
      setItems([]);
      setCreatedName(null);
    } catch (caughtError) {
      setActionError(friendlyError(caughtError));
    }
  }

  if (status === "loading") {
    return (
      <main className="mx-auto flex min-h-[50vh] max-w-3xl items-center justify-center px-4 py-12">
        <p className="flex items-center gap-2 text-sm font-bold text-plum">
          <Spinner /> Opening your pad…
        </p>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="mx-auto flex min-h-[50vh] max-w-md items-center px-4 py-12">
        <section
          role="alert"
          className="w-full rounded-[20px_15px_23px_14px] border-2 border-danger bg-danger-soft p-7 text-center shadow-[5px_6px_0_var(--plum)]"
        >
          <h1 className="font-display text-3xl font-normal text-plum">
            The pad wouldn’t open.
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

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-note text-xs font-semibold text-plum">
            YOUR STUDY CLUB SCRAPBOOK
          </p>
          <h1 className="mt-2 font-display text-[2.75rem] font-normal leading-[1.05] tracking-tight text-plum sm:text-5xl">
            The Studypad.
          </h1>
          <p className="mt-4 max-w-lg text-sm font-semibold leading-6 text-plum-soft">
            Build a deck right here: search the catalogue, add cards inline, or
            invent a word of your own. Turn the words into a study pile when
            you’re ready.
          </p>
        </div>
        <p className="rounded-full border-2 border-plum bg-butter-light px-3 py-1 text-xs font-extrabold text-plum">
          {items.length} saved
        </p>
      </header>

      {actionError ? (
        <p
          role="alert"
          className="mt-5 rounded-[12px_15px_11px_14px] border-2 border-danger bg-danger-soft px-4 py-3 text-sm font-bold leading-6 text-danger"
        >
          {actionError}
        </p>
      ) : null}

      <StudypadDeckBuilder
        padWordIds={new Set(wordItems.map((item) => item.termId))}
        onRefresh={refreshPad}
      />

      {items.length === 0 ? (
        <section className="mt-8 rounded-[18px_24px_16px_22px] border-2 border-dashed border-plum bg-cream/70 p-8 text-center">
          <span aria-hidden="true" className="font-display text-4xl text-tangerine">
            ✳
          </span>
          <h2 className="mt-3 font-display text-2xl font-normal text-plum">
            Nothing tucked in yet.
          </h2>
          <p className="mt-2 text-sm font-semibold leading-6 text-plum-soft">
            Search above to add a catalogue card, or create a word that isn’t in
            the library yet.
          </p>
        </section>
      ) : (
        <>
          <section aria-label="Saved cards" className="mt-8 grid gap-3">
            {items.map((item) => {
              const text = item.simplified ?? item.char ?? "";
              return (
                <article
                  key={`${item.termType}-${item.termId}`}
                  className="flex flex-wrap items-center gap-4 rounded-[14px_19px_13px_17px] border-2 border-plum bg-cream p-4 shadow-[3px_4px_0_var(--plum)]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-hanzi text-3xl font-medium leading-tight text-plum">
                      {text}
                    </p>
                    <p className="mt-1 font-display text-lg text-plum">
                      {item.pinyin}
                    </p>
                    <p className="mt-1 text-xs font-semibold leading-5 text-plum-soft">
                      {item.firstDef}
                    </p>
                  </div>
                  <span className="rotate-2 rounded-md border border-plum bg-butter-light px-2 py-0.5 text-[10px] font-extrabold text-plum">
                    {item.mastery === null ? "new" : `Lv ${item.mastery}`}
                  </span>
                  {item.ownWord ? (
                    <span className="rounded-[5px_7px_4px_6px] border border-plum/35 bg-lilac px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-plum">
                      your word
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void removeItem(item)}
                    className="text-xs font-semibold text-red-700 hover:underline"
                  >
                    Remove
                  </button>
                </article>
              );
            })}
          </section>

          <section aria-label="Pad actions" className="mt-6 flex flex-wrap items-center gap-3">
            {wordItems.length > 0 ? (
              <Button
                variant="primary"
                className="flex-1"
                onClick={() => void makePile()}
                disabled={isCreating}
              >
                {isCreating ? <Spinner /> : null}
                {isCreating
                  ? "Building your pile…"
                  : `Make these a study pile (${wordItems.length} ${
                      wordItems.length === 1 ? "word" : "words"
                    })`}
              </Button>
            ) : hanziItems.length > 0 ? (
              <p className="flex-1 rounded-[12px_15px_11px_14px] border-2 border-dashed border-plum/40 bg-butter-light/60 px-4 py-3 text-xs font-semibold leading-5 text-plum-soft">
                Study piles are built from word cards only. Your{" "}
                {hanziItems.length} character{" "}
                {hanziItems.length === 1 ? "save stays" : "saves stay"} here for
                reference.
              </p>
            ) : null}

            <Button variant="secondary" onClick={() => void clearPad()}>
              Clear pad
            </Button>
          </section>

          {createdName ? (
            <div
              role="status"
              aria-live="polite"
              className="mt-4 rounded-[13px_16px_12px_15px] border-2 border-plum bg-pistachio px-4 py-3 text-sm font-bold text-plum shadow-[3px_4px_0_var(--plum)]"
            >
              “{createdName}” is on your desk.{" "}
              <Link
                href="/dashboard"
                className={buttonStyles("ghost", "min-h-0 px-1 py-0 underline")}
              >
                Open the dashboard
              </Link>
            </div>
          ) : null}
        </>
      )}
    </main>
  );
}
