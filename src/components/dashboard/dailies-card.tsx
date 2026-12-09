import type { DailyChallenge } from "@/components/api-types";

export function DailiesCard({ dailies }: { dailies: DailyChallenge[] }) {
  return (
    <section
      aria-labelledby="dailies-title"
      className="rounded-[20px_15px_23px_14px] border-2 border-plum bg-cream p-5 shadow-[5px_6px_0_var(--plum)] sm:p-6"
    >
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <p className="font-note text-[10px] font-semibold text-plum">TODAY’S CLUB CARD</p>
          <h2 id="dailies-title" className="mt-1 font-display text-3xl font-normal text-plum">
            Three little goals
          </h2>
        </div>
        <span aria-hidden="true" className="rotate-6 font-display text-3xl text-tangerine">✳</span>
      </div>

      {dailies.length === 0 ? (
        <p className="mt-5 rounded-xl border-2 border-dashed border-plum/30 bg-butter-light/60 p-4 text-sm font-semibold text-plum-soft">
          Today’s goals are still being pinned up.
        </p>
      ) : (
        <ul className="mt-4">
          {dailies.map((daily) => {
            const safeTarget = Math.max(0, daily.target);
            const safeProgress = Math.max(0, daily.progress);
            const shownProgress = Math.min(safeProgress, safeTarget);
            const percent = daily.done || safeTarget === 0
              ? 100
              : (shownProgress / safeTarget) * 100;

            return (
              <li
                key={daily.kind}
                className="border-t-[1.5px] border-dashed border-plum/25 py-4 first:border-t-0 first:pt-2 last:pb-0"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold leading-5 text-plum">{daily.label}</h3>
                    <p className="mt-1 text-xs font-bold text-plum-soft">
                      {safeProgress} / {safeTarget}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {daily.xpAwarded ? (
                      <span className="rotate-3 rounded-[6px_8px_5px_7px] border-2 border-plum bg-tangerine px-2 py-0.5 text-[10px] font-extrabold text-plum shadow-[2px_2px_0_var(--plum)]">
                        +20 XP
                      </span>
                    ) : null}
                    {daily.done ? (
                      <span className="-rotate-6 rounded-[50%] border-2 border-plum bg-pistachio px-2 py-0.5 text-sm font-extrabold text-plum">
                        <span aria-hidden="true">✓</span>
                        <span className="sr-only">Complete</span>
                      </span>
                    ) : null}
                  </div>
                </div>
                <div
                  role="progressbar"
                  aria-label={daily.label}
                  aria-valuemin={0}
                  aria-valuemax={safeTarget > 0 ? safeTarget : 1}
                  aria-valuenow={safeTarget > 0 ? shownProgress : 1}
                  className="mt-2 h-2.5 rounded-full border-2 border-plum bg-butter-light p-[1px]"
                >
                  <div
                    className={`h-full rounded-full ${daily.done ? "bg-plum" : "bg-tangerine"}`}
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
