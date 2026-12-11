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
    description: "Brand new to Chinese. Start with the first words.",
    symbol: "✳",
    tone: "pink",
  },
  {
    value: "some",
    title: "I already know some",
    description: "Mark words you know so early rounds can skip them.",
    symbol: "字",
    tone: "lilac",
  },
  {
    value: "place",
    title: "Not sure — help me place",
    description: "Browse sample words and mark the ones you already know.",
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
      <h2 id="persona-title" className="font-display text-4xl font-normal leading-tight text-plum">
        Where are you starting?
      </h2>
      <p className="mt-3 text-sm font-semibold leading-6 text-plum-soft">
        Pick the closest fit.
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
