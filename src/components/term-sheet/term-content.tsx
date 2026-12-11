import type { SentenceView, TermMastery } from "@/components/api-types";
import { ExampleSentence } from "@/components/example-sentence";
import { HandwritingPracticeDisclosure } from "@/components/handwriting-practice";
import { tonesFromMarkedPinyin } from "@/components/pinyin-utils";
import { TonePinyin } from "@/components/study/tone-pinyin";
import type { LoadedTerm } from "@/components/term-sheet/types";

const dueDateFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatDueDate(dueAt: string): string {
  const date = new Date(dueAt);
  return Number.isNaN(date.getTime()) ? "Due date unavailable" : dueDateFormatter.format(date);
}

function vectorLabel(vector: string): string {
  return vector.replaceAll("→", " → ");
}

function MasteryList({ mastery }: { mastery: TermMastery[] }) {
  return (
    <section aria-labelledby="mastery-title" className="mt-6">
      <h3 id="mastery-title" className="font-display text-2xl font-normal text-plum">
        Your review marks
      </h3>
      {mastery.length === 0 ? (
        <p className="mt-3 rounded-xl border-2 border-dashed border-plum/30 bg-butter-light/60 p-4 text-sm font-semibold text-plum-soft">
          Not in your review queue yet.
        </p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {mastery.map((item) => (
            <li
              key={item.vector}
              className="rounded-[11px_14px_10px_13px] border-2 border-plum/25 bg-butter-light/65 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold capitalize text-plum">{vectorLabel(item.vector)}</span>
                <span className="rotate-2 rounded-md border border-plum bg-cream px-2 py-0.5 text-[10px] font-extrabold text-plum">
                  Lv {item.level}
                </span>
              </div>
              <p className="mt-2 text-[11px] font-bold text-plum-soft">
                Due {formatDueDate(item.dueAt)} · {item.correctCount} right · {item.wrongCount} missed
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MeaningList({ meanings }: { meanings: string[] }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {meanings.map((meaning, index) => (
        <li key={`${meaning}-${index}`} className="rounded-[7px_10px_6px_9px] bg-butter-light px-3 py-1.5 text-sm font-bold leading-6 text-plum">
          {meaning}
        </li>
      ))}
    </ul>
  );
}

function Examples({ sentences }: { sentences: SentenceView[] }) {
  if (sentences.length === 0) return null;

  return (
    <section aria-labelledby="examples-title" className="mt-6">
      <h3 id="examples-title" className="font-display text-2xl font-normal text-plum">
        Examples
      </h3>
      <div className="mt-3 grid gap-3">
        {sentences.slice(0, 3).map((sentence) => (
          <ExampleSentence key={sentence.id} sentence={sentence} showLevel />
        ))}
      </div>
    </section>
  );
}

export function TermContent({
  term,
  preferTraditional,
}: {
  term: LoadedTerm;
  preferTraditional: boolean;
}) {
  if (term.type === "word") {
    const word = term.details;
    const primary = preferTraditional ? word.traditional : word.simplified;
    const secondary = preferTraditional ? word.simplified : word.traditional;

    return (
      <article className="rounded-[18px_24px_16px_22px] border-2 border-plum bg-cream p-5 shadow-[4px_5px_0_var(--plum)]">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[10px] font-extrabold uppercase tracking-wide text-plum-soft">Word</p>
          <span className="rounded-md bg-plum px-2 py-1 text-[10px] font-extrabold text-cream">HSK {word.hskLevel}</span>
        </div>
        <p lang={preferTraditional ? "zh-Hant" : "zh-CN"} className="mt-6 break-words font-hanzi text-6xl font-medium leading-tight text-plum">
          {primary}
        </p>
        {secondary !== primary ? (
          <p lang={preferTraditional ? "zh-CN" : "zh-Hant"} className="mt-2 font-hanzi text-2xl text-plum-soft">
            <span className="mr-2 font-sans text-[10px] font-extrabold uppercase">
              {preferTraditional ? "Simplified" : "Traditional"}
            </span>
            {secondary}
          </p>
        ) : null}
        <p className="mt-4 font-display text-3xl leading-9">
          <TonePinyin pinyinMarked={word.pinyinMarked} tones={word.tones} />
        </p>

        <h3 className="mt-7 text-[11px] font-extrabold uppercase tracking-[0.1em] text-plum-soft">Meanings</h3>
        <MeaningList meanings={word.definitions} />
        <MasteryList mastery={word.mastery} />
        <Examples sentences={word.sentences ?? []} />
      </article>
    );
  }

  const hanzi = term.details;
  const primary = preferTraditional ? hanzi.traditional : hanzi.char;
  const secondary = preferTraditional ? hanzi.char : hanzi.traditional;

  return (
    <article className="rounded-[18px_24px_16px_22px] border-2 border-plum bg-cream p-5 shadow-[4px_5px_0_var(--plum)]">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-extrabold uppercase tracking-wide text-plum-soft">Character</p>
        <span className="rounded-md bg-plum px-2 py-1 text-[10px] font-extrabold text-cream">HSK {hanzi.hskMinLevel}</span>
      </div>
      <p lang={preferTraditional ? "zh-Hant" : "zh-CN"} className="mt-6 font-hanzi text-7xl font-medium leading-none text-plum">
        {primary}
      </p>
      {secondary !== primary ? (
        <p lang={preferTraditional ? "zh-CN" : "zh-Hant"} className="mt-3 font-hanzi text-2xl text-plum-soft">
          <span className="mr-2 font-sans text-[10px] font-extrabold uppercase">
            {preferTraditional ? "Simplified" : "Traditional"}
          </span>
          {secondary}
        </p>
      ) : null}
      <p className="mt-3 text-xs font-extrabold text-plum-soft">{hanzi.strokeCount} strokes</p>

      <h3 className="mt-6 text-[11px] font-extrabold uppercase tracking-[0.1em] text-plum-soft">Meanings</h3>
      <MeaningList meanings={hanzi.meanings} />
      <HandwritingPracticeDisclosure
        char={hanzi.char}
        strokeData={hanzi.strokeData ?? null}
      />

      <h3 className="mt-7 font-display text-2xl font-normal text-plum">Readings</h3>
      {hanzi.readings.length === 0 ? (
        <p className="mt-3 text-sm font-semibold text-plum-soft">No readings are listed for this character yet.</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {hanzi.readings.map((reading, index) => (
            <li key={`${reading.pinyinNum}-${index}`} className="rounded-[10px_13px_9px_12px] bg-tone-surface p-3">
              <p className="font-display text-2xl">
                <TonePinyin
                  pinyinMarked={reading.pinyinMarked}
                  tones={tonesFromMarkedPinyin(reading.pinyinMarked)}
                />
              </p>
              <p className="mt-1 text-xs font-semibold leading-5 text-plum-soft">{reading.gloss.join(" · ")}</p>
            </li>
          ))}
        </ul>
      )}

      <MasteryList mastery={hanzi.mastery} />
      <Examples sentences={hanzi.sentences ?? []} />
    </article>
  );
}
