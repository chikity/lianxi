import type { Persona } from "@/components/api-types";
import { Button } from "@/components/button";
import { OptionCard } from "@/components/welcome/option-card";

const options: {
  value: Persona;
  title: string;
  description: string;
  symbol: string;
  tone: "pink" | "lilac" | "butter";
}[] = [
  {
    value: "fresh",
    title: "Fresh start",
    description: "Brand new to Chinese. We’ll begin with the very first page.",
    symbol: "✳",
    tone: "pink",
  },
  {
    value: "some",
    title: "I already know some",
    description: "Mark familiar words so your first rounds feel like yours.",
    symbol: "字",
    tone: "lilac",
  },
  {
    value: "place",
    title: "Not sure — help me place",
    description: "Browse a few words and mark whatever already looks familiar.",
    symbol: "?",
    tone: "butter",
  },
];

interface PersonaStepProps {
  selected: Persona | null;
  onSelect: (persona: Persona) => void;
  onNext: () => void;
}

export function PersonaStep({ selected, onSelect, onNext }: PersonaStepProps) {
  return (
    <section aria-labelledby="persona-title" className="animate-rise-in">
      <p className="font-note text-xs font-semibold text-plum">FIRST, A LITTLE ABOUT YOU</p>
      <h2 id="persona-title" className="mt-2 font-display text-4xl font-normal leading-tight text-plum">
        Where are you starting?
      </h2>
      <p className="mt-3 text-sm font-semibold leading-6 text-plum-soft">
        There’s no wrong place to begin. Pick the closest fit.
      </p>

      <div className="mt-7 grid gap-5">
        {options.map((option) => (
          <OptionCard
            key={option.value}
            {...option}
            selected={selected === option.value}
            onSelect={() => onSelect(option.value)}
          />
        ))}
      </div>

      <div className="mt-8 flex justify-end">
        <Button variant="accent" onClick={onNext} disabled={selected === null}>
          Next <span aria-hidden="true">→</span>
        </Button>
      </div>
    </section>
  );
}
