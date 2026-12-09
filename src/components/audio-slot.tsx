"use client";

import { useEffect, useRef, useState } from "react";
import { getJson } from "@/components/api";
import type { AudioSpikeEntry, AudioSpikeResponse } from "@/components/api-types";

let spikePromise: Promise<AudioSpikeResponse> | null = null;

function loadSpike(): Promise<AudioSpikeResponse> {
  spikePromise ??= getJson<AudioSpikeResponse>("/api/audio-spike").catch(() => ({
    enabled: false,
    entries: {},
  }));
  return spikePromise;
}

export function AudioSlot({ simplified }: { simplified: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [entry, setEntry] = useState<AudioSpikeEntry | null>(null);
  const [playbackError, setPlaybackError] = useState(false);

  useEffect(() => {
    let active = true;
    setEntry(null);
    setPlaybackError(false);

    void loadSpike().then((spike) => {
      if (!active || !spike.enabled) return;
      setEntry(spike.entries[simplified] ?? null);
    });

    return () => {
      active = false;
    };
  }, [simplified]);

  if (!entry) return null;

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        aria-label="Play sample audio"
        onClick={() => {
          const audio = audioRef.current;
          if (!audio) return;
          setPlaybackError(false);
          audio.currentTime = 0;
          void audio.play().catch(() => setPlaybackError(true));
        }}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 border-plum bg-pistachio px-3 py-1 font-sans text-[11px] font-extrabold text-plum shadow-[2px_2px_0_var(--plum)] transition-transform duration-150 hover:-translate-y-px"
      >
        <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
          <path d="M4 8h3l4-3v10l-4-3H4V8Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5" />
          <path d="M14 7.5c1.3 1.4 1.3 3.6 0 5M15.5 5c2.6 2.8 2.6 7.2 0 10" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
        </svg>
        sample audio
      </button>
      <audio ref={audioRef} preload="none" src={`/audio/spike/${entry.file}`} className="hidden" />
      {playbackError ? (
        <span role="alert" className="font-sans text-[10px] font-bold text-danger">Audio couldn’t play.</span>
      ) : null}
    </span>
  );
}
