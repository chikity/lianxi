import type { HeatmapDay } from "@/components/api-types";

function intensityClass(answered: number): string {
  if (answered >= 6) return "border-plum bg-plum";
  if (answered >= 3) return "border-plum/25 bg-[var(--heat-mid)]";
  if (answered >= 1) return "border-plum/20 bg-butter-light";
  return "border-plum/10 bg-cream/45";
}

export function PracticeHeatmap({ days }: { days: HeatmapDay[] }) {
  const today = new Date().toISOString().slice(0, 10);
  const firstTimestamp = days[0] ? Date.parse(`${days[0].date}T00:00:00Z`) : Number.NaN;
  const firstWeekday = Number.isNaN(firstTimestamp)
    ? 0
    : (new Date(firstTimestamp).getUTCDay() + 6) % 7;
  const cells: (HeatmapDay | null)[] = Array.from(
    { length: firstWeekday },
    () => null,
  );

  cells.push(...days);
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <section
      aria-labelledby="heatmap-title"
      className="relative rotate-[0.3deg] rounded-[15px_22px_14px_20px] border-2 border-plum bg-cream p-5 shadow-[5px_6px_0_var(--plum)] sm:p-6"
    >
      <span
        aria-hidden="true"
        className="absolute -top-3 left-1/2 h-6 w-20 -translate-x-1/2 rotate-2 border-x border-plum/10 bg-butter-light/85"
      />
      <p className="font-note text-[10px] font-semibold text-plum">SMALL MARKS, STEADY PRACTICE</p>
      <h2 id="heatmap-title" className="mt-1 font-display text-3xl font-normal text-plum">
        Your practice paper
      </h2>
      <p className="mt-2 text-xs font-semibold text-plum-soft">84 days, oldest to newest.</p>

      {days.length === 0 ? (
        <p className="mt-5 rounded-xl border-2 border-dashed border-plum/30 bg-butter-light/60 p-4 text-sm font-semibold text-plum-soft">
          Your first answered question will leave a little mark here.
        </p>
      ) : (
        <>
          <div className="mt-6 overflow-x-auto pb-2">
            <ol
              aria-label="Daily practice activity"
              className="mx-auto grid w-max grid-flow-col grid-rows-7 gap-1"
            >
              {cells.map((day, index) => {
                if (day === null) {
                  return <li key={`blank-${index}`} aria-hidden="true" className="size-3 sm:size-4" />;
                }

                const isToday = day.date === today;
                return (
                  <li
                    key={day.date}
                    title={`${day.date}: ${day.answered} answered, ${day.correct} correct`}
                    className={`size-3 rounded-[4px] border sm:size-4 ${intensityClass(day.answered)} ${
                      isToday ? "ring-2 ring-tangerine ring-offset-1 ring-offset-cream" : ""
                    }`}
                  >
                    <span className="sr-only">
                      {day.date}: {day.answered} answered, {day.correct} correct
                      {isToday ? ", today" : ""}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t-[1.5px] border-dashed border-plum/25 pt-3">
            <div className="flex items-center gap-2 text-[10px] font-bold text-plum-soft">
              <span>Less</span>
              {[0, 1, 3, 6].map((amount) => (
                <span
                  key={amount}
                  aria-hidden="true"
                  className={`size-3 rounded-[3px] border ${intensityClass(amount)}`}
                />
              ))}
              <span>More</span>
            </div>
            <p className="text-[10px] font-bold text-plum-soft">Today has a tangerine edge.</p>
          </div>
        </>
      )}
    </section>
  );
}
