import Link from "next/link";
import { Button, buttonStyles } from "@/components/button";
import { CheckIcon } from "@/components/icons";

export interface SessionStats {
  totalAnswered: number;
  firstAttempts: number;
  firstTryCorrect: number;
}

interface StudySummaryProps {
  stats: SessionStats;
  hadQuestions: boolean;
  finishError: string | null;
  /** True when the round was served from the offline snapshot. */
  offlineRound?: boolean;
  onStudyAgain: () => void;
  onRetryFinish: () => void;
}

export function StudySummary({
  stats,
  hadQuestions,
  finishError,
  offlineRound,
  onStudyAgain,
  onRetryFinish,
}: StudySummaryProps) {
  const accuracy =
    stats.firstAttempts > 0
      ? Math.round((stats.firstTryCorrect / stats.firstAttempts) * 100)
      : null;

  return (
    <main className="mx-auto w-full max-w-md px-4 py-12 sm:px-6 sm:py-16">
      <section className="animate-rise-in relative rounded-[25px_18px_28px_16px] border-2 border-plum bg-cream p-6 text-center shadow-[6px_7px_0_var(--plum)] sm:p-8">
        <span
          aria-hidden="true"
          className="absolute -right-3 -top-6 rotate-12 font-display text-6xl text-tangerine"
        >
          ✳
        </span>
        <span className="animate-stamp-in mx-auto flex size-16 -rotate-6 items-center justify-center rounded-[48%_42%_46%_43%] border-2 border-plum bg-pistachio text-plum shadow-[3px_4px_0_var(--plum)]">
          <CheckIcon className="size-8" />
        </span>
        <h1 className="mt-7 font-display text-[2.65rem] font-normal leading-none tracking-tight text-plum">
          {hadQuestions ? "Session complete." : "All caught up."}
        </h1>
        <p className="mx-auto mt-4 max-w-sm text-sm font-semibold leading-6 text-plum-soft">
          {hadQuestions
            ? "You finished this round."
            : "There are no questions in this schedule right now."}
        </p>
        {offlineRound ? (
          <p className="mx-auto mt-3 max-w-sm rounded-[12px_15px_11px_14px] border-2 border-tangerine bg-butter-light px-4 py-2 text-xs font-bold leading-5 text-plum">
            Saved on this device. Mastery and due dates are recomputed when you
            reconnect.
          </p>
        ) : null}

        <dl className="mt-8 grid grid-cols-2 divide-x-2 divide-plum rounded-[14px_18px_13px_16px] border-2 border-plum bg-butter-light px-3 py-6">
          <div className="px-3">
            <dt className="text-xs font-extrabold leading-5 text-plum-soft">
              First-try accuracy
            </dt>
            <dd className="mt-2 font-display text-5xl font-normal text-plum">
              {accuracy === null ? "—" : `${accuracy}%`}
            </dd>
          </div>
          <div className="px-3">
            <dt className="text-xs font-extrabold leading-5 text-plum-soft">
              Total answered
            </dt>
            <dd className="mt-2 font-display text-5xl font-normal text-plum">
              {stats.totalAnswered}
            </dd>
          </div>
        </dl>

        {stats.firstAttempts > 0 ? (
          <p className="mt-3 text-xs font-semibold leading-5 text-plum-soft">
            {stats.firstTryCorrect} correct across {stats.firstAttempts} first attempts
          </p>
        ) : null}

        {finishError ? (
          <div
            role="alert"
            className="mt-6 rounded-[12px_15px_11px_14px] border-2 border-danger bg-danger-soft p-4 text-left"
          >
            <p className="text-sm font-extrabold text-danger">
              We couldn’t close this session
            </p>
            <p className="mt-1 text-sm font-semibold leading-6 text-danger">{finishError}</p>
            <Button
              variant="secondary"
              className="mt-3 w-full"
              onClick={onRetryFinish}
            >
              Try saving again
            </Button>
          </div>
        ) : null}

        <div className="mt-8 grid gap-4">
          <Button variant="accent" className="w-full" onClick={onStudyAgain}>
            Study another round
          </Button>
          <Link href="/dashboard" className={buttonStyles("secondary", "w-full")}>
            Back to study piles
          </Link>
        </div>
      </section>
    </main>
  );
}
