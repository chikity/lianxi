interface OptionCardProps {
  title: string;
  description: string;
  symbol: string;
  tone: "pink" | "lilac" | "butter";
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export function OptionCard({
  title,
  description,
  symbol,
  tone,
  selected,
  disabled = false,
  onSelect,
}: OptionCardProps) {
  const tones = {
    pink: "bg-pink",
    lilac: "bg-lilac",
    butter: "bg-butter-light",
  };

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      disabled={disabled}
      className={`relative w-full rounded-[18px_13px_21px_12px] border-2 border-plum p-5 text-left shadow-[4px_5px_0_var(--plum)] transition-[transform,box-shadow,background-color] duration-150 hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0_var(--plum)] disabled:cursor-not-allowed disabled:opacity-60 disabled:transform-none ${
        selected ? "bg-pistachio" : tones[tone]
      }`}
    >
      <span aria-hidden="true" className="absolute right-4 top-3 font-display text-3xl text-plum/65">
        {selected ? "✓" : symbol}
      </span>
      <span className="block max-w-[85%] font-display text-2xl font-normal leading-tight text-plum">
        {title}
      </span>
      <span className="mt-2 block max-w-[90%] text-sm font-bold leading-6 text-plum-soft">
        {description}
      </span>
      <span className="sr-only">{selected ? "Selected" : "Not selected"}</span>
    </button>
  );
}
