import Link from "next/link";

interface LevelProgressProps {
  xp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
}

export function LevelProgress({
  xp,
  level,
  xpIntoLevel,
  xpForNextLevel,
}: LevelProgressProps) {
  const progress =
    xpForNextLevel > 0
      ? Math.min(100, Math.max(0, (xpIntoLevel / xpForNextLevel) * 100))
      : 100;

  return (
    <aside
      aria-label={`Level ${level}, ${xp} total XP`}
      className="w-full max-w-xs rotate-1 rounded-[14px_18px_13px_16px] border-2 border-plum bg-butter-light p-4 shadow-[4px_5px_0_var(--plum)] sm:w-auto sm:min-w-72"
    >
      <div className="flex items-center justify-between gap-4">
        <span className="rounded-[7px_9px_6px_8px] bg-plum px-3 py-1 text-xs font-extrabold text-cream">
          LV {level}
        </span>
        <span className="text-xs font-extrabold text-plum">{xp} XP total</span>
      </div>
      <p className="mt-3 text-sm font-extrabold text-plum">
        {xpForNextLevel > 0
          ? `Lv ${level} · ${xpIntoLevel} / ${xpForNextLevel} to next`
          : `Lv ${level} · every page counts`}
      </p>
      <div
        role="progressbar"
        aria-label="Progress to the next level"
        aria-valuemin={0}
        aria-valuemax={xpForNextLevel > 0 ? xpForNextLevel : 1}
        aria-valuenow={xpForNextLevel > 0 ? Math.min(xpIntoLevel, xpForNextLevel) : 1}
        className="mt-2 h-3 rounded-full border-2 border-plum bg-cream p-[2px]"
      >
        <div
          className="h-full rounded-full bg-tangerine"
          style={{ width: `${progress}%` }}
        />
      </div>
      <Link
        href="/welcome"
        className="mt-3 inline-block rounded-md text-xs font-extrabold text-plum underline decoration-tangerine decoration-2 underline-offset-4"
      >
        Adjust setup
      </Link>
    </aside>
  );
}
