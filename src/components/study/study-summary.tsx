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
  onStudyAgain: () => void;
  onRetryFinish: () => void;
}

export function StudySummary({
  stats,
  hadQuestions,
  finishError,
  onStudyAgain,
  onRetryFinish,
}: StudySummaryProps) {
  const accuracy =
    stats.firstAttempts > 0
      ? Math.round((stats.firstTryCorrect / stats.firstAttempts) * 100)
      : null;

  return (
    <main className="mx-auto w-full max-w-md px-4 py-10 sm:px-6 sm:py-16">
      <section className="animate-rise-in rounded-3xl border border-stone-200/90 bg-white p-6 text-center shadow-[0_20px_60px_-30px_rgba(68,64,60,0.38)] sm:p-9">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
          <CheckIcon className="size-7" />
        </span>
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800">
          A little more familiar
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-stone-950">
          {hadQuestions ? "Session complete" : "All caught up"}
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-stone-600">
          {hadQuestions
            ? "You reached the end of this round. A little steady practice goes a long way."
            : "There are no questions in this schedule right now. Check back after your next review is due."}
        </p>

        <dl className="mt-8 grid grid-cols-2 divide-x divide-stone-200 rounded-2xl bg-stone-50 px-3 py-6">
          <div className="px-3">
            <dt className="text-xs font-medium leading-5 text-stone-500">
              First-try accuracy
            </dt>
            <dd className="mt-2 font-display text-4xl font-semibold text-stone-950">
              {accuracy === null ? "—" : `${accuracy}%`}
            </dd>
          </div>
          <div className="px-3">
            <dt className="text-xs font-medium leading-5 text-stone-500">
              Total answered
            </dt>
            <dd className="mt-2 font-display text-4xl font-semibold text-stone-950">
              {stats.totalAnswered}
            </dd>
          </div>
        </dl>

        {stats.firstAttempts > 0 ? (
          <p className="mt-3 text-xs leading-5 text-stone-500">
            {stats.firstTryCorrect} correct across {stats.firstAttempts} first attempts
          </p>
        ) : null}

        {finishError ? (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-left"
          >
            <p className="text-sm font-semibold text-rose-900">
              We couldn’t close this session
            </p>
            <p className="mt-1 text-sm leading-6 text-rose-800">{finishError}</p>
            <Button
              variant="secondary"
              className="mt-3 w-full border-rose-200 bg-white text-rose-900 hover:bg-rose-100"
              onClick={onRetryFinish}
            >
              Try saving again
            </Button>
          </div>
        ) : null}

        <div className="mt-8 grid gap-3">
          <Button className="w-full" onClick={onStudyAgain}>
            Study again
          </Button>
          <Link href="/dashboard" className={buttonStyles("secondary", "w-full")}>
            Back to dashboard
          </Link>
        </div>
      </section>
    </main>
  );
}
