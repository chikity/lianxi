import type { Pace } from "@/components/api-types";
import { Button, Spinner } from "@/components/button";
import { OptionCard } from "@/components/welcome/option-card";

const options: {
  value: Pace;
  title: string;
  description: string;
  symbol: string;
  tone: "pink" | "lilac" | "butter";
}[] = [
  {
    value: "relaxed",
    title: "Relaxed",
    description: "3 new words per round. A gentle trickle, easy to keep.",
    symbol: "3",
    tone: "pink",
  },
  {
    value: "normal",
    title: "Normal",
    description: "6 new words per round. A steady little stack.",
    symbol: "6",
    tone: "lilac",
  },
  {
    value: "review_only",
    title: "Review only",
    description: "No new words. Just keep what you already know fresh.",
    symbol: "↺",
    tone: "butter",
  },
];

interface PaceStepProps {
  selected: Pace | null;
  isFinishing: boolean;
  error: string | null;
  successMessage: string | null;
  onSelect: (pace: Pace) => void;
  onBack: () => void;
  onFinish: () => void;
}

export function PaceStep({
  selected,
  isFinishing,
  error,
  successMessage,
  onSelect,
  onBack,
  onFinish,
}: PaceStepProps) {
  return (
    <section aria-labelledby="pace-title" className="animate-rise-in">
      <p className="font-note text-xs font-semibold text-plum">LAST LITTLE DECISION</p>
      <h2 id="pace-title" className="mt-2 font-display text-4xl font-normal leading-tight text-plum">
        How full should each round feel?
      </h2>
      <p className="mt-3 text-sm font-semibold leading-6 text-plum-soft">
        You can adjust this later. Consistency beats a heroic Tuesday.
      </p>

      <div className="mt-7 grid gap-5">
        {options.map((option) => (
          <OptionCard
            key={option.value}
            {...option}
            selected={selected === option.value}
            disabled={isFinishing}
            onSelect={() => onSelect(option.value)}
          />
        ))}
      </div>

      {error ? (
        <p role="alert" className="mt-5 rounded-xl border-2 border-danger bg-danger-soft px-4 py-3 text-sm font-bold leading-6 text-danger">
          {error}
        </p>
      ) : null}

      {successMessage ? (
        <div role="status" aria-live="polite" className="mt-6 -rotate-1 rounded-[13px_16px_12px_15px] border-2 border-plum bg-pistachio px-5 py-4 shadow-[3px_4px_0_var(--plum)]">
          <p className="font-note text-[10px] font-semibold text-plum">A STARTING POINT, PINNED DOWN</p>
          <p className="mt-1 font-display text-2xl font-normal leading-tight text-plum">{successMessage}</p>
          <p className="mt-2 text-xs font-bold text-plum-soft">On to your study desk…</p>
        </div>
      ) : null}

      <div className="mt-8 flex items-center justify-between gap-4">
        <Button variant="ghost" onClick={onBack} disabled={isFinishing}>
          <span aria-hidden="true">←</span> Back
        </Button>
        <Button
          variant="accent"
          onClick={onFinish}
          disabled={selected === null || isFinishing}
        >
          {isFinishing && !successMessage ? <Spinner /> : null}
          {successMessage ? "Done ✓" : isFinishing ? "Setting up your stack…" : "Finish setup"}
        </Button>
      </div>
    </section>
  );
}
