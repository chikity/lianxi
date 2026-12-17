"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { friendlyError, postJson } from "@/components/api";
import type { OkResponse } from "@/components/api-types";
import { AppHeader } from "@/components/app-header";
import { BrandMark } from "@/components/brand";
import { Button, Spinner } from "@/components/button";
import { ArrowRightIcon } from "@/components/icons";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const result = await postJson<OkResponse>("/api/auth/login", {
        email: email.trim(),
      });

      if (!result.ok) {
        setError("We couldn’t sign you in. Please check your email and try again.");
        return;
      }

      // Honour ?next= (safe relative paths only) so links that bounce
      // through login — e.g. the triage QR — land where they were headed.
      const nextParam = new URLSearchParams(window.location.search).get("next");
      const target =
        nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
          ? nextParam
          : "/dashboard";
      router.push(target);
      router.refresh();
    } catch (caughtError) {
      setError(friendlyError(caughtError));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen overflow-hidden">
      <AppHeader />

      <main className="relative mx-auto flex min-h-[calc(100vh-4.75rem)] max-w-md items-center px-4 py-14 sm:px-6">
        <span
          aria-hidden="true"
          className="absolute -left-14 top-20 -z-10 size-44 rotate-12 rounded-[42%_48%_40%_46%] border-2 border-plum/20 bg-pink/60"
        />
        <span
          aria-hidden="true"
          className="absolute -right-16 bottom-20 -z-10 size-48 -rotate-12 rounded-[48%_40%_46%_42%] border-2 border-plum/20 bg-lilac/70"
        />

        <section className="animate-rise-in relative w-full rounded-[28px_18px_26px_17px] border-2 border-plum bg-cream p-6 shadow-[6px_7px_0_var(--plum)] sm:p-9">
          <span
            aria-hidden="true"
            className="absolute -top-3 left-1/2 h-7 w-24 -translate-x-1/2 rotate-2 border-x border-plum/10 bg-butter-light/85"
          />
          <BrandMark size="md" />
          <h1 className="mt-7 font-display text-[2.75rem] font-normal leading-none tracking-tight text-plum">
            Sign in
          </h1>
          <p className="mt-4 text-sm font-semibold leading-6 text-plum-soft">
            Use your email to sign in. First time here? We’ll create your study
            schedules automatically.
          </p>

          <form className="mt-8" onSubmit={(event) => void handleSubmit(event)}>
            <label
              htmlFor="email"
              className="block text-sm font-extrabold text-plum"
            >
              Email address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={isSubmitting}
              aria-describedby={error ? "email-hint login-error" : "email-hint"}
              placeholder="you@example.com"
              className="mt-2 h-13 w-full rounded-[13px_16px_12px_15px] border-2 border-plum bg-cream-light px-4 text-base font-semibold text-plum placeholder:font-normal placeholder:text-plum-soft/75 transition-[background-color,box-shadow] hover:bg-[var(--input-focus)] focus:bg-[var(--input-focus)] disabled:cursor-not-allowed disabled:opacity-60"
            />
            <p id="email-hint" className="mt-2 text-xs font-semibold leading-5 text-plum-soft">
              One email, no separate sign-up form.
            </p>

            <div aria-live="polite" className="min-h-0">
              {error ? (
                <p
                  id="login-error"
                  role="alert"
                  className="mt-4 rounded-[12px_15px_11px_14px] border-2 border-danger bg-danger-soft px-4 py-3 text-sm font-bold leading-6 text-danger"
                >
                  {error}
                </p>
              ) : null}
            </div>

            <Button
              type="submit"
              variant="accent"
              className="mt-6 w-full"
              disabled={isSubmitting || email.trim().length === 0}
            >
              {isSubmitting ? <Spinner /> : null}
              {isSubmitting ? "Signing in…" : "Sign in"}
              {!isSubmitting ? <ArrowRightIcon /> : null}
            </Button>
          </form>
        </section>
      </main>
    </div>
  );
}
