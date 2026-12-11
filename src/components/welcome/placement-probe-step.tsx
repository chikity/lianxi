"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { friendlyError, getJson, isUnauthorized } from "@/components/api";
import type { PlacementSamplesResponse } from "@/components/api-types";
import { Button, Spinner } from "@/components/button";
import { tonesFromMarkedPinyin } from "@/components/pinyin-utils";
import { TonePinyin } from "@/components/study/tone-pinyin";

interface PlacementProbeStepProps {
  onBack: () => void;
  onContinue: (placedLevel: number) => void;
}

export function PlacementProbeStep({
  onBack,
  onContinue,
}: PlacementProbeStepProps) {
  const router = useRouter();
  const [samples, setSamples] = useState<PlacementSamplesResponse["levels"]>([]);
  const [knownIds, setKnownIds] = useState<Set<number>>(new Set());
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const requested = useRef(false);

  const loadSamples = useCallback(async () => {
    setStatus("loading");
    setError(null);

    try {
      const result = await getJson<PlacementSamplesResponse>(
        "/api/onboarding/placement-samples",
      );
      setSamples(result.levels);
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
    if (requested.current) return;
    requested.current = true;
    void loadSamples();
  }, [loadSamples]);

  const knownCountFor = (wordIds: number[]) =>
    wordIds.filter((id) => knownIds.has(id)).length;
  const passingLevels = samples
    .filter((group) => knownCountFor(group.words.map((word) => word.id)) >= 3)
    .map((group) => group.level);
  const placedLevel = Math.max(1, ...passingLevels);
  const hasKnownWords = knownIds.size > 0;

  function toggleKnown(id: number) {
    setKnownIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section aria-labelledby="probe-title" className="animate-rise-in">
      <h2 id="probe-title" className="font-display text-4xl font-normal leading-tight text-plum">
        Which words do you already know?
      </h2>
      <p className="mt-3 text-sm font-semibold leading-6 text-plum-soft">
        Tap the words you already know. Three known words in a row suggest a
        comfortable level.
      </p>

      {status === "loading" ? (
        <div role="status" className="mt-7">
          <div className="grid gap-5 motion-safe:animate-pulse" aria-hidden="true">
            {[0, 1].map((item) => (
              <div key={item} className="rounded-[16px] border-2 border-plum/25 bg-cream/60 p-4">
                <div className="h-6 w-16 rounded bg-plum/10" />
                <div className="mt-4 grid grid-cols-2 gap-3 min-[400px]:grid-cols-3 sm:grid-cols-5">
                  {[0, 1, 2, 3, 4].map((chip) => (
                    <div key={chip} className="h-28 rounded-xl bg-plum/10" />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 flex items-center justify-center gap-2 text-sm font-bold text-plum">
            <Spinner /> Loading sample words…
          </p>
        </div>
      ) : null}

      {status === "error" ? (
        <div role="alert" className="mt-7 rounded-[16px] border-2 border-danger bg-danger-soft p-5 text-center">
          <p className="text-sm font-bold leading-6 text-danger">{error}</p>
          <Button variant="secondary" className="mt-4" onClick={() => void loadSamples()}>
            Try the samples again
          </Button>
        </div>
      ) : null}

      {status === "ready" && samples.length === 0 ? (
        <div className="mt-7 rounded-[16px_20px_15px_18px] border-2 border-dashed border-plum bg-cream p-6 text-center shadow-[3px_4px_0_var(--plum)]">
          <p className="font-display text-2xl text-plum">No sample words available.</p>
          <p className="mt-2 text-sm font-semibold leading-6 text-plum-soft">
            You can start with HSK 1.
          </p>
          <Button variant="secondary" className="mt-5" onClick={() => onContinue(1)}>
            Continue with HSK 1
          </Button>
        </div>
      ) : null}

      {status === "ready" && samples.length > 0 ? (
        <>
          <div className="mt-7 grid gap-6">
            {samples.map((group) => {
              const ids = group.words.map((word) => word.id);
              const knownCount = knownCountFor(ids);
              const passes = knownCount >= 3;

              return (
                <section
                  key={group.level}
                  aria-label={`HSK ${group.level} samples`}
                  className="rounded-[15px_20px_14px_18px] border-t-[1.5px] border-dashed border-plum/30 bg-cream/45 px-3 py-4"
                >
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="inline-block -rotate-1 rounded-[7px] border-2 border-plum bg-butter-light px-3 py-1 font-display text-xl font-normal text-plum shadow-[2px_2px_0_var(--plum)]">
                      HSK {group.level}
                    </h3>
                    <span className={`text-[11px] font-extrabold ${passes ? "tone-1" : "text-plum-soft"}`}>
                      {passes ? "✓ " : ""}{knownCount} / {group.words.length} familiar
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 min-[400px]:grid-cols-3 sm:grid-cols-5">
                    {group.words.map((word) => {
                      const selected = knownIds.has(word.id);
                      return (
                        <button
                          key={word.id}
                          type="button"
                          aria-pressed={selected}
                          aria-label={`${selected ? "Unmark" : "Mark"} ${word.simplified} as familiar`}
                          onClick={() => toggleKnown(word.id)}
                          className={`relative min-h-28 rounded-[13px_10px_15px_9px] border-2 border-plum bg-cream p-3 text-center shadow-[2px_3px_0_var(--plum)] transition-transform duration-150 hover:-translate-y-0.5 ${
                            selected ? "-rotate-1 ring-2 ring-tangerine ring-offset-2 ring-offset-butter" : ""
                          }`}
                        >
                          {selected ? (
                            <span aria-hidden="true" className="absolute right-1.5 top-1 flex size-5 items-center justify-center rounded-full border border-plum bg-pistachio text-xs font-extrabold">✓</span>
                          ) : null}
                          <span lang="zh-CN" className="block font-hanzi text-2xl font-medium text-plum">
                            {word.simplified}
                          </span>
                          <span className="mt-1.5 block font-display text-sm leading-5">
                            <TonePinyin
                              pinyinMarked={word.pinyinMarked}
                              tones={tonesFromMarkedPinyin(word.pinyinMarked)}
                            />
                          </span>
                          <span lang="zh-Hant" className="mt-1 block font-hanzi text-xs text-plum-soft">
                            {word.traditional}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

        </>
      ) : null}

      {/* Sticky so the placement hint and Continue stay in view while the
          level samples scroll — the probe is several screens long on a phone. */}
      <div className="sticky bottom-0 z-10 mt-6 border-t-2 border-plum/25 bg-butter pt-4 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        {status === "ready" && samples.length > 0 ? (
          <div className="rounded-[12px_15px_11px_14px] border-2 border-plum bg-pistachio px-4 py-3 shadow-[3px_3px_0_var(--plum)]">
            <p aria-live="polite" className="text-sm font-extrabold text-plum">
              {hasKnownWords
                ? `Looking like HSK ${placedLevel}.`
                : "No words marked. Starting at HSK 1."}
            </p>
            <p className="mt-1 text-xs font-semibold leading-5 text-plum-soft">
              Placement uses the highest level with at least three known words,
              or HSK 1.
            </p>
          </div>
        ) : null}

        <div className="mt-4 flex items-center justify-between gap-4">
          <Button variant="ghost" onClick={onBack}>
            <span aria-hidden="true">←</span> Back
          </Button>
          {status === "ready" && samples.length > 0 ? (
            <Button variant="accent" onClick={() => onContinue(placedLevel)}>
              Continue <span aria-hidden="true">→</span>
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
