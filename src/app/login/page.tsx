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

      router.push("/dashboard");
      router.refresh();
    } catch (caughtError) {
      setError(friendlyError(caughtError));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen">
      <AppHeader />

      <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md items-center px-4 py-12 sm:px-6">
        <section className="animate-rise-in w-full rounded-3xl border border-stone-200/90 bg-white p-6 shadow-[0_22px_60px_-30px_rgba(68,64,60,0.35)] sm:p-9">
          <BrandMark size="md" />
          <p className="mt-7 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800">
            Your practice awaits
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-stone-950">
            Welcome to Lianxi
          </h1>
          <p className="mt-3 text-sm leading-6 text-stone-600">
            Enter your email to sign in. New here? We’ll create your account
            automatically.
          </p>

          <form className="mt-8" onSubmit={(event) => void handleSubmit(event)}>
            <label
              htmlFor="email"
              className="block text-sm font-semibold text-stone-800"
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
              className="mt-2 h-12 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-4 text-base text-stone-900 placeholder:text-stone-400 transition-colors hover:border-stone-400 focus:border-emerald-700 focus:bg-white disabled:cursor-not-allowed disabled:opacity-60"
            />
            <p id="email-hint" className="mt-2 text-xs leading-5 text-stone-500">
              One email is all you need—there’s no separate sign-up step.
            </p>

            <div aria-live="polite" className="min-h-0">
              {error ? (
                <p
                  id="login-error"
                  role="alert"
                  className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-800"
                >
                  {error}
                </p>
              ) : null}
            </div>

            <Button
              type="submit"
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
