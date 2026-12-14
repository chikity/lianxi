"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  friendlyError,
  getJson,
  isUnauthorized,
  postJson,
} from "@/components/api";
import type {
  ActiveQuizResponse,
  AnswerResponse,
  OkResponse,
  Question,
  StartQuizResponse,
} from "@/components/api-types";
import { Button, buttonStyles, Spinner } from "@/components/button";
import { ArrowLeftIcon } from "@/components/icons";
import {
  AnswerFeedback,
  type SubmittedAnswer,
} from "@/components/study/answer-feedback";
import { LessonCard } from "@/components/study/lesson-card";
import { QuestionPanel } from "@/components/study/question-panel";
import {
  StudySummary,
  type SessionStats,
} from "@/components/study/study-summary";
import {
  appendOfflineEvent,
  deleteOfflineSession,
  loadOfflineSession,
  saveOfflineSession,
  syncOfflineOutbox,
} from "@/lib/offline-client";
import {
  markOfflineQuestion,
  remainingOfflineQuestions,
  toPublicOfflineQuestion,
  type OfflineSession,
} from "@/lib/offline-store";
import { nextMastery } from "@/lib/srs";

const emptyStats: SessionStats = {
  totalAnswered: 0,
  firstAttempts: 0,
  firstTryCorrect: 0,
};

type StudyPhase =
  | "loading"
  | "introduction"
  | "study"
  | "finishing"
  | "summary"
  | "error";

function firstStudyPhase(questions: readonly Question[]): StudyPhase {
  return questions.some(
    (question) => question.kind === "new" && question.introduction,
  )
    ? "introduction"
    : "study";
}

function LoadingState({ finishing }: { finishing: boolean }) {
  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-md items-center justify-center px-4 py-12">
      <div className="text-center" role="status" aria-live="polite">
        <span className="mx-auto flex size-16 -rotate-6 items-center justify-center rounded-[48%_42%_46%_43%] border-2 border-plum bg-pistachio text-plum shadow-[3px_4px_0_var(--plum)]">
          <Spinner className="size-6" />
        </span>
        <h1 className="mt-7 font-display text-[2rem] font-normal leading-tight text-plum">
          {finishing ? "Finishing session…" : "Loading study session…"}
        </h1>
        <p className="mt-3 text-sm font-semibold leading-6 text-plum-soft">
          {finishing ? "Saving your progress." : "Loading questions."}
        </p>
      </div>
    </main>
  );
}

interface SessionErrorProps {
  message: string;
  onRetry: () => void;
}

function SessionError({ message, onRetry }: SessionErrorProps) {
  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-md items-center px-4 py-12">
      <section
        role="alert"
        className="w-full -rotate-[0.4deg] rounded-[24px_17px_26px_15px] border-2 border-danger bg-danger-soft p-7 text-center shadow-[5px_6px_0_var(--plum)] sm:p-9"
      >
        <h1 className="font-display text-3xl font-normal leading-tight text-plum">
          Could not start this session
        </h1>
        <p className="mt-3 text-sm font-semibold leading-6 text-danger">{message}</p>
        <div className="mt-7 grid gap-4">
          <Button variant="accent" onClick={onRetry}>Try again</Button>
          <Link href="/dashboard" className={buttonStyles("secondary", "w-full")}>
            Back to study piles
          </Link>
        </div>
      </section>
    </main>
  );
}

function SetAsideBanner() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="animate-rise-in relative mr-1.5 flex items-start gap-3 rounded-[22px_16px_24px_18px] border-2 border-plum bg-butter-light px-5 py-4 text-plum shadow-[4px_5px_0_var(--plum)]"
    >
      <span aria-hidden="true" className="mt-0.5 flex size-7 shrink-0 items-center justify-center font-display text-2xl text-tangerine">
        ✳
      </span>
      <div className="pr-3">
        <h2 className="font-display text-2xl font-normal leading-tight">
          We’ll set this one aside.
        </h2>
        <p className="mt-1 text-sm font-bold leading-6 text-plum-soft">
          It will return in another round. Review the answer below.
        </p>
      </div>
    </div>
  );
}

export function StudySession({ scheduleId }: { scheduleId: string }) {
  const router = useRouter();
  const [phase, setPhase] = useState<StudyPhase>("loading");
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [queue, setQueue] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [initialTotal, setInitialTotal] = useState(0);
  const [turn, setTurn] = useState(0);
  const [feedback, setFeedback] = useState<AnswerResponse | null>(null);
  const [submission, setSubmission] = useState<SubmittedAnswer | null>(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [reaskIds, setReaskIds] = useState<Set<string>>(new Set());
  const [attemptedQids, setAttemptedQids] = useState<Set<string>>(new Set());
  const [wrongAttempts, setWrongAttempts] = useState<Record<string, number>>({});
  const [setAsideQid, setSetAsideQid] = useState<string | null>(null);
  const [stats, setStats] = useState<SessionStats>(emptyStats);
  const [isAnswering, setIsAnswering] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [answerError, setAnswerError] = useState<string | null>(null);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  /** Transient confirmation shown after the outbox drains on reconnect. */
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [offlineResult, setOfflineResult] = useState<{
    correct: boolean;
    correctText: string;
    localLevel: number;
  } | null>(null);
  const answerInFlight = useRef(false);
  const startedSchedule = useRef<string | null>(null);
  const offlineSession = useRef<OfflineSession | null>(null);
  const offlineAnswered = useRef<Set<string>>(new Set());

  const finishOfflineSession = useCallback(async (snapshot: OfflineSession) => {
    setPhase("finishing");
    await appendOfflineEvent({
      type: "finish",
      sessionId: snapshot.sessionId,
      finishedAt: new Date().toISOString(),
    });
    await deleteOfflineSession(snapshot.scheduleId);
    offlineSession.current = null;
    setOfflineResult(null);
    setPhase("summary");
  }, []);

  const startOfflineSession = useCallback(
    async (numericScheduleId: number): Promise<boolean> => {
      const snapshot = await loadOfflineSession(numericScheduleId);
      if (!snapshot) return false;

      const remaining = remainingOfflineQuestions(snapshot);
      offlineSession.current = snapshot;
      offlineAnswered.current = new Set(
        snapshot.questions
          .filter((question) => question.answered)
          .map((question) => question.qid),
      );

      setOffline(true);
      setSessionId(snapshot.sessionId);
      setQueue(remaining.map(toPublicOfflineQuestion));
      setInitialTotal(snapshot.total);
      setCardIndex(0);

      if (remaining.length === 0) {
        await finishOfflineSession(snapshot);
        return true;
      }

      setPhase(firstStudyPhase(remaining));
      return true;
    },
    [finishOfflineSession],
  );

  const finishSession = useCallback(
    async (id: number) => {
      setPhase("finishing");
      setFinishError(null);

      try {
        const result = await postJson<OkResponse>("/api/quiz/finish", {
          sessionId: id,
        });

        if (!result.ok) {
          throw new Error("The session didn’t close cleanly. Please try again.");
        }

        setPhase("summary");
      } catch (caughtError) {
        if (isUnauthorized(caughtError)) {
          router.replace("/login");
          return;
        }

        setFinishError(friendlyError(caughtError));
        setPhase("summary");
      }
    },
    [router],
  );

  const startSession = useCallback(async () => {
    const numericScheduleId = Number(scheduleId);

    if (!Number.isInteger(numericScheduleId) || numericScheduleId <= 0) {
      setStartError("This study link isn’t valid. Return to your dashboard and choose a schedule.");
      setPhase("error");
      return;
    }

    answerInFlight.current = false;
    setPhase("loading");
    setSessionId(null);
    setQueue([]);
    setIndex(0);
    setInitialTotal(0);
    setTurn(0);
    setFeedback(null);
    setSubmission(null);
    setCardIndex(0);
    setReaskIds(new Set());
    setAttemptedQids(new Set());
    setWrongAttempts({});
    setSetAsideQid(null);
    setStats(emptyStats);
    setIsAnswering(false);
    setStartError(null);
    setAnswerError(null);
    setFinishError(null);
    setOffline(false);
    setOfflineResult(null);
    offlineSession.current = null;
    offlineAnswered.current = new Set();

    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        const restored = await startOfflineSession(numericScheduleId);
        if (restored) return;
        setStartError(
          "You’re offline and this pile has no saved copy yet. Reconnect once to download it.",
        );
        setPhase("error");
        return;
      }

      // Drain any pending offline answers before adopting/starting online.
      await syncOfflineOutbox();

      const active = await getJson<ActiveQuizResponse>(
        `/api/quiz/active?scheduleId=${numericScheduleId}`,
      );

      if (active.active) {
        if (active.questions.length === 0) {
          // The active round has no work left: close it, then start fresh.
          const finished = await postJson<OkResponse>("/api/quiz/finish", {
            sessionId: active.sessionId,
          });

          if (!finished.ok) {
            throw new Error(
              "The session didn’t close cleanly. Please try again.",
            );
          }
        } else {
          setSessionId(active.sessionId);
          setQueue(active.questions);
          // Total comes from the full round, so completed starts at doneCount.
          setInitialTotal(active.total);
          setStats(active.stats ?? emptyStats);
          setCardIndex(0);

          // Resume shows cards for every not-done new question; a re-shown
          // card after refresh is acceptable teaching content.
          setPhase(firstStudyPhase(active.questions));
          return;
        }
      }

      const result = await postJson<StartQuizResponse>("/api/quiz/start", {
        scheduleId: numericScheduleId,
      });

      setSessionId(result.sessionId);
      setQueue(result.questions);
      setInitialTotal(result.questions.length);
      setCardIndex(0);

      if (result.questions.length === 0) {
        await finishSession(result.sessionId);
      } else {
        setPhase(firstStudyPhase(result.questions));
      }
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }

      const restored = await startOfflineSession(numericScheduleId);
      if (restored) return;

      setStartError(friendlyError(caughtError));
      setPhase("error");
    }
  }, [finishSession, router, scheduleId, startOfflineSession]);

  useEffect(() => {
    if (startedSchedule.current === scheduleId) {
      return;
    }

    startedSchedule.current = scheduleId;
    void startSession();
  }, [scheduleId, startSession]);

  // Mobile browsers keep the previous page's scroll offset when the study
  // session mounts and grows. Land at the top on mount and whenever the phase
  // adopts a queue (introduction/study) or reaches the summary.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (phase === "loading" || phase === "finishing") return;
    window.scrollTo(0, 0);
  }, [phase]);

  useEffect(() => {
    function handleOnline() {
      setOffline(false);
      void syncOfflineOutbox().then((synced) => {
        if (synced) {
          setSyncNotice("Back online — your offline answers synced.");
          window.setTimeout(() => setSyncNotice(null), 6000);
        }
      });
    }

    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, []);

  const currentQuestion = queue[index];
  const newCards = queue.filter(
    (question) => question.kind === "new" && question.introduction,
  );
  const activeCard = newCards[cardIndex];
  const freshRemaining = queue.filter(
    (question) => !attemptedQids.has(question.qid),
  ).length;
  const completed = Math.min(
    initialTotal,
    Math.max(0, initialTotal - freshRemaining),
  );
  const progress = initialTotal > 0 ? (completed / initialTotal) * 100 : 0;

  function handleIntroductionContinue() {
    if (phase !== "introduction") {
      return;
    }

    if (cardIndex + 1 < newCards.length) {
      setCardIndex((current) => current + 1);
    } else {
      setPhase("study");
    }
  }

  async function handleOfflineAnswer(answer: string) {
    const question = currentQuestion;
    const snapshot = offlineSession.current;
    if (!question || !snapshot || answerInFlight.current) return;

    answerInFlight.current = true;
    setIsAnswering(true);

    const full = snapshot.questions.find((entry) => entry.qid === question.qid);
    const correctOptionId = full?.correctOptionId;
    const correct =
      question.inputMode === "mc" &&
      correctOptionId !== undefined &&
      answer === correctOptionId;

    const firstAttempt = !offlineAnswered.current.has(question.qid);
    offlineAnswered.current.add(question.qid);

    const wrongAttemptCount = (wrongAttempts[question.qid] ?? 0) + 1;
    const shouldSetAside = !correct && wrongAttemptCount >= 3;
    const beforeLevel = full?.masteryLevel ?? 0;
    const localLevel = firstAttempt
      ? nextMastery(beforeLevel, correct)
      : beforeLevel;
    const correctText =
      full?.options?.find((option) => option.id === correctOptionId)?.text ??
      "—";

    try {
      const updated = markOfflineQuestion(snapshot, question.qid, {
        answered: true,
        done: correct || shouldSetAside,
        masteryLevel: localLevel,
      });
      offlineSession.current = updated;
      await saveOfflineSession(updated);
      await appendOfflineEvent({
        type: "answer",
        sessionId: snapshot.sessionId,
        qid: question.qid,
        answer,
        answeredAt: new Date().toISOString(),
      });
    } catch {
      // Local persistence is best effort; the round still continues.
    }

    setAttemptedQids((current) => new Set(current).add(question.qid));
    if (!correct) {
      setWrongAttempts((current) => ({
        ...current,
        [question.qid]: wrongAttemptCount,
      }));
    }

    setStats((current) => ({
      totalAnswered: current.totalAnswered + 1,
      firstAttempts: current.firstAttempts + (firstAttempt ? 1 : 0),
      firstTryCorrect:
        current.firstTryCorrect + (firstAttempt && correct ? 1 : 0),
    }));

    const remaining = queue.filter((_, itemIndex) => itemIndex !== index);
    const nextQueue =
      correct || shouldSetAside ? remaining : [...remaining, question];
    const nextIndex =
      remaining.length === 0 || index >= remaining.length ? 0 : index;

    setQueue(nextQueue);
    setIndex(nextIndex);
    setReaskIds((current) => {
      const next = new Set(current);

      if (correct || shouldSetAside) {
        next.delete(question.qid);
      } else {
        next.add(question.qid);
      }

      return next;
    });
    setSetAsideQid(shouldSetAside ? question.qid : null);
    setOfflineResult({ correct, correctText, localLevel });

    answerInFlight.current = false;
    setIsAnswering(false);
  }

  async function handleAnswer(answer: string) {
    if (
      phase !== "study" ||
      answerInFlight.current ||
      isAnswering ||
      feedback !== null ||
      offlineResult !== null ||
      sessionId === null ||
      !currentQuestion
    ) {
      return;
    }

    if (offline) {
      await handleOfflineAnswer(answer);
      return;
    }

    answerInFlight.current = true;
    setIsAnswering(true);
    setAnswerError(null);
    const question = currentQuestion;

    try {
      const result = await postJson<AnswerResponse>("/api/quiz/answer", {
        sessionId,
        qid: question.qid,
        answer,
      });

      const wrongAttemptCount = (wrongAttempts[question.qid] ?? 0) + 1;
      const shouldSetAside = !result.correct && wrongAttemptCount >= 3;

      setAttemptedQids((current) => new Set(current).add(question.qid));
      if (!result.correct) {
        setWrongAttempts((current) => ({
          ...current,
          [question.qid]: wrongAttemptCount,
        }));
      }

      setStats((current) => ({
        totalAnswered: current.totalAnswered + 1,
        firstAttempts: current.firstAttempts + (result.firstAttempt ? 1 : 0),
        firstTryCorrect:
          current.firstTryCorrect + (result.firstAttempt && result.correct ? 1 : 0),
      }));

      const remaining = queue.filter((_, itemIndex) => itemIndex !== index);
      const nextQueue =
        result.correct || shouldSetAside ? remaining : [...remaining, question];
      const nextIndex =
        remaining.length === 0 || index >= remaining.length ? 0 : index;

      setQueue(nextQueue);
      setIndex(nextIndex);
      setReaskIds((current) => {
        const next = new Set(current);

        if (result.correct || shouldSetAside) {
          next.delete(question.qid);
        } else {
          next.add(question.qid);
        }

        return next;
      });
      setSetAsideQid(shouldSetAside ? question.qid : null);
      setSubmission({ value: answer, inputMode: question.inputMode });
      setFeedback(result);
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }

      setAnswerError(friendlyError(caughtError));
    } finally {
      answerInFlight.current = false;
      setIsAnswering(false);
    }
  }

  function handleNext() {
    if (feedback === null && offlineResult === null) {
      return;
    }

    setSetAsideQid(null);

    if (queue.length === 0) {
      if (offline && offlineSession.current) {
        void finishOfflineSession(offlineSession.current);
      } else if (sessionId !== null) {
        void finishSession(sessionId);
      }
      return;
    }

    setFeedback(null);
    setOfflineResult(null);
    setSubmission(null);
    setAnswerError(null);
    setTurn((current) => current + 1);
    // Cards are a one-time phase at the start of the round; once the quiz has
    // begun, every next question stays in quiz mode.
    setPhase("study");
  }

  if (phase === "loading") {
    return <LoadingState finishing={false} />;
  }

  if (phase === "finishing") {
    return <LoadingState finishing />;
  }

  if (phase === "error") {
    return (
      <SessionError
        message={startError ?? "Something went wrong. Please try again."}
        onRetry={() => void startSession()}
      />
    );
  }

  if (phase === "summary") {
    return (
      <>
        {syncNotice ? (
          /* The completion card is the page; a transient confirmation must not
             push it down for six seconds and then drop it back. Float it as a
             toast above the tab bar, the way account rewind confirms. */
          <p
            role="status"
            className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-[60] w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-[12px_15px_11px_14px] border-2 border-plum bg-pistachio px-4 py-2 text-center text-xs font-bold leading-5 text-plum shadow-[4px_5px_0_var(--plum)] sm:bottom-5"
          >
            {syncNotice}
          </p>
        ) : null}
        <StudySummary
          stats={stats}
          hadQuestions={initialTotal > 0}
          offlineRound={offline}
          finishError={finishError}
          onStudyAgain={() => void startSession()}
          onRetryFinish={() => {
            if (sessionId !== null) {
              void finishSession(sessionId);
            }
          }}
        />
      </>
    );
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-6 sm:px-6 sm:py-10">
      <h1 className="sr-only">Study session</h1>

      <div className="flex items-center justify-between gap-4">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-lg py-2 text-sm font-extrabold text-plum transition-transform duration-150 hover:-translate-x-0.5"
        >
          <ArrowLeftIcon />
          Study piles
        </Link>
        {phase === "introduction" ? (
          <p className="text-[11px] font-bold text-plum-soft">
            New words · {cardIndex + 1} / {newCards.length}
          </p>
        ) : null}
      </div>

      {offline ? (
        <p
          role="status"
          className="mt-4 rounded-[12px_15px_11px_14px] border-2 border-tangerine bg-butter-light px-4 py-2 text-xs font-bold leading-5 text-plum"
        >
          Offline — answers will sync when you reconnect.
        </p>
      ) : null}
      {syncNotice ? (
        <p
          role="status"
          className="animate-rise-in mt-4 rounded-[12px_15px_11px_14px] border-2 border-plum bg-pistachio px-4 py-2 text-xs font-bold leading-5 text-plum"
        >
          {syncNotice}
        </p>
      ) : null}

      {phase !== "introduction" ? (
        <div className="mt-5">
          <div className="flex items-center justify-between gap-3 text-xs font-extrabold text-plum">
            <span>
              {completed} / {initialTotal} · {reaskIds.size} to re-ask
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Questions attempted"
            aria-valuemin={0}
            aria-valuemax={initialTotal}
            aria-valuenow={completed}
            aria-valuetext={`${completed} of ${initialTotal} attempted, ${reaskIds.size} to re-ask`}
            className="mt-2 h-3 rounded-full border-2 border-plum bg-cream p-[2px]"
          >
            <div
              className="h-full rounded-full bg-tangerine transition-[width] duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      ) : null}

      <div className="mt-7">
        {feedback ? (
          <>
            {setAsideQid !== null ? <SetAsideBanner /> : null}
            <div className={setAsideQid !== null ? "[&>section>div:first-child]:hidden" : undefined}>
              <AnswerFeedback
                result={feedback}
                submission={submission}
                isFinishing={false}
                onNext={handleNext}
              />
            </div>
          </>
        ) : offlineResult ? (
          <>
            {setAsideQid !== null ? <SetAsideBanner /> : null}
            <section
              aria-label="Offline answer feedback"
              className={`animate-rise-in rounded-[22px_16px_24px_18px] border-2 border-plum px-5 py-5 shadow-[4px_5px_0_var(--plum)] ${
                offlineResult.correct ? "bg-pistachio" : "bg-pink"
              }`}
            >
              <h2 className="font-display text-2xl font-normal leading-tight text-plum">
                {offlineResult.correct ? "Correct." : "Incorrect. This question will return."}
              </h2>
              <p className="mt-2 text-sm font-semibold leading-6 text-plum-soft">
                Correct answer:{" "}
                <span className="font-hanzi text-lg text-plum">
                  {offlineResult.correctText}
                </span>{" "}
                · Local Lv {offlineResult.localLevel}
              </p>
              <p className="mt-1 text-[11px] font-bold leading-5 text-plum-soft">
                Saved on this device. Mastery and due dates are recomputed when
                you reconnect.
              </p>
              <Button className="mt-5 w-full" onClick={handleNext}>
                On to the next one
                <span aria-hidden="true">→</span>
              </Button>
            </section>
          </>
        ) : phase === "introduction" && activeCard?.introduction ? (
          <LessonCard
            details={activeCard.introduction}
            onContinue={handleIntroductionContinue}
            isLastCard={cardIndex + 1 >= newCards.length}
          />
        ) : currentQuestion ? (
          <QuestionPanel
            key={`${currentQuestion.qid}-${turn}`}
            question={currentQuestion}
            isSubmitting={isAnswering}
            error={answerError}
            onAnswer={(answer) => void handleAnswer(answer)}
          />
        ) : (
          <section className="rounded-[24px_17px_26px_15px] border-2 border-plum bg-cream p-7 text-center shadow-[5px_6px_0_var(--plum)]">
            <h2 className="font-display text-3xl font-normal text-plum">
              No more questions
            </h2>
            <p className="mt-3 text-sm font-semibold leading-6 text-plum-soft">
              Start a fresh session to rebuild your review queue.
            </p>
            <Button variant="accent" className="mt-6" onClick={() => void startSession()}>
              Start a fresh session
            </Button>
          </section>
        )}
      </div>

    </main>
  );
}
