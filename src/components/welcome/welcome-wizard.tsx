"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { friendlyError, isUnauthorized, postJson } from "@/components/api";
import type { OkResponse, Pace, Persona } from "@/components/api-types";
import { MarkKnownStep } from "@/components/welcome/mark-known-step";
import { PaceStep } from "@/components/welcome/pace-step";
import { PersonaStep } from "@/components/welcome/persona-step";

type WizardStep = "persona" | "known" | "pace";

const stepDetails: { key: WizardStep; label: string }[] = [
  { key: "persona", label: "About you" },
  { key: "known", label: "Known words" },
  { key: "pace", label: "Your pace" },
];

export function WelcomeWizard() {
  const router = useRouter();
  const [step, setStep] = useState<WizardStep>("persona");
  const [persona, setPersona] = useState<Persona | null>(null);
  const [pace, setPace] = useState<Pace | null>(null);
  const [knownIds, setKnownIds] = useState<Set<number>>(new Set());
  const [isFinishing, setIsFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);

  const goToPace = useCallback(() => {
    setStep("pace");
  }, []);

  const stepIndex = stepDetails.findIndex((detail) => detail.key === step);

  function nextFromPersona() {
    if (persona === null) return;
    setStep(persona === "fresh" ? "pace" : "known");
  }

  function toggleKnown(id: number) {
    setKnownIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function finishWizard() {
    if (persona === null || pace === null || isFinishing) return;

    setIsFinishing(true);
    setFinishError(null);

    try {
      const result = await postJson<OkResponse>("/api/onboarding/complete", {
        persona,
        pace,
      });

      if (!result.ok) {
        setFinishError("Your setup didn’t save. Give it one more try.");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }

      setFinishError(friendlyError(caughtError));
    } finally {
      setIsFinishing(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-9 sm:px-6 sm:py-13">
      <header className="max-w-xl">
        <p className="font-note text-xs font-semibold text-plum">WELCOME TO YOUR STUDY CLUB</p>
        <h1 className="mt-2 font-display text-[2.75rem] font-normal leading-[1.05] tracking-tight text-plum sm:text-5xl">
          Let’s set up your study desk.
        </h1>
        <p className="mt-4 text-sm font-semibold leading-6 text-plum-soft">
          A few small decisions, then straight to the words.
        </p>
      </header>

      <div className="mb-9 mt-8">
        <div className="flex items-center justify-between gap-3 text-[11px] font-extrabold uppercase tracking-wide text-plum-soft">
          <span>Step {stepIndex + 1} of 3</span>
          <span>{stepDetails[stepIndex]?.label}</span>
        </div>
        <ol aria-label="Setup progress" className="mt-3 grid grid-cols-3 gap-3">
          {stepDetails.map((detail, index) => (
            <li
              key={detail.key}
              aria-current={index === stepIndex ? "step" : undefined}
              className="text-[10px] font-extrabold text-plum"
            >
              <div
                aria-hidden="true"
                className={`mb-1.5 h-2 rounded-full border-2 border-plum ${
                  index <= stepIndex ? "bg-tangerine" : "bg-cream"
                }`}
              />
              {detail.label}
            </li>
          ))}
        </ol>
      </div>

      <div aria-live="polite" className="sr-only">
        Step {stepIndex + 1} of 3: {stepDetails[stepIndex]?.label}
      </div>

      {step === "persona" ? (
        <PersonaStep
          selected={persona}
          onSelect={setPersona}
          onNext={nextFromPersona}
        />
      ) : null}

      {step === "known" ? (
        <MarkKnownStep
          knownIds={knownIds}
          onToggle={toggleKnown}
          onBack={() => setStep("persona")}
          onComplete={goToPace}
        />
      ) : null}

      {step === "pace" ? (
        <PaceStep
          selected={pace}
          isFinishing={isFinishing}
          error={finishError}
          onSelect={setPace}
          onBack={() => setStep(persona === "fresh" ? "persona" : "known")}
          onFinish={() => void finishWizard()}
        />
      ) : null}
    </main>
  );
}
