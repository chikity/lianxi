import type { ForecastDay } from "@/components/api-types";

const weekdayFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "narrow",
  timeZone: "UTC",
});

function forecastClass(count: number): string {
  if (count >= 6) return "border-plum bg-plum text-cream";
  if (count >= 3) return "border-plum/25 bg-[var(--heat-mid)] text-plum";
  if (count >= 1) return "border-plum/20 bg-butter-light text-plum";
  return "border-plum/10 bg-cream/45 text-plum-soft";
}

export function ForecastStrip({
  days,
  holidayDays = [],
}: {
  days: ForecastDay[];
  holidayDays?: string[];
}) {
  const cells = Array.from({ length: 7 }, (_, index) => days[index] ?? null);

  return (
    <ol aria-label="review forecast" className="grid grid-cols-7 gap-1.5">
      {cells.map((day, index) => {
        if (!day) {
          return (
            <li key={`empty-${index}`} className="rounded-[7px] border border-plum/10 bg-cream/35 py-1.5 text-center text-[10px] text-plum-soft">
              <span aria-hidden="true">·</span>
              <span className="sr-only">No forecast available</span>
            </li>
          );
        }

        const date = new Date(`${day.date}T00:00:00Z`);
        const weekday = Number.isNaN(date.getTime()) ? "·" : weekdayFormatter.format(date);
        const isHoliday = holidayDays.includes(day.date);

        return (
          <li
            key={day.date}
            title={`${day.date}: ${day.count} due${isHoliday ? " · day off" : ""}`}
            className={`relative rounded-[7px_9px_6px_8px] border px-0.5 py-1 text-center ${forecastClass(day.count)} ${
              isHoliday ? "border-dashed bg-[var(--holiday-surface)]" : ""
            } ${
              index === 0 ? "ring-1 ring-tangerine ring-offset-1 ring-offset-cream" : ""
            }`}
          >
            {isHoliday ? (
              <span
                aria-hidden="true"
                className="absolute right-1 top-1 size-1.5 rounded-full bg-tangerine/80"
              />
            ) : null}
            <span aria-hidden="true" className="block text-[9px] font-extrabold leading-none">{weekday}</span>
            <span aria-hidden="true" className="mt-1 block text-[11px] font-extrabold leading-none">{day.count}</span>
            <span className="sr-only">{day.date}: {day.count} reviews due{isHoliday ? ", day off" : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}
