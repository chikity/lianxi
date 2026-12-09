const toneClasses = ["tone-0", "tone-1", "tone-2", "tone-3", "tone-4"];

function getToneClass(tone: number | undefined): string {
  return tone !== undefined && Number.isInteger(tone) && tone >= 0 && tone <= 4
    ? toneClasses[tone]
    : "tone-0";
}

interface TonePinyinProps {
  pinyinMarked: string;
  tones: number[];
  className?: string;
}

export function TonePinyin({
  pinyinMarked,
  tones,
  className = "",
}: TonePinyinProps) {
  const syllables = pinyinMarked.trim().split(/\s+/).filter(Boolean);

  return (
    <span lang="zh-Latn-pinyin" className={`font-medium ${className}`}>
      {syllables.map((syllable, index) => (
        <span
          key={`${syllable}-${index}`}
          className={`${getToneClass(tones[index])} whitespace-nowrap`}
        >
          {syllable}
          {index < syllables.length - 1 ? " " : null}
        </span>
      ))}
    </span>
  );
}

const legendTones = [
  { value: "1", label: "high", className: "tone-1" },
  { value: "2", label: "rising", className: "tone-2" },
  { value: "3", label: "dipping", className: "tone-3" },
  { value: "4", label: "falling", className: "tone-4" },
  { value: "0", label: "neutral", className: "tone-0" },
];

export function ToneLegend() {
  return (
    <div className="border-t border-stone-200/80 pt-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">
        Pinyin tone colors
      </p>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2 text-[11px] font-medium">
        {legendTones.map((tone) => (
          <li
            key={tone.value}
            className={`${tone.className} inline-flex items-center gap-1.5`}
          >
            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
            {tone.value} {tone.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
