"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { friendlyError, isUnauthorized, postJson } from "@/components/api";
import type { OkResponse } from "@/components/api-types";
import { BrandLockup } from "@/components/brand";
import { Button, buttonStyles, Spinner } from "@/components/button";
import { ScriptToggle } from "@/components/script-toggle";
import { ThemeToggle } from "@/components/theme-toggle";

interface AppHeaderProps {
  action?: "signIn" | "signOut" | "none";
}

export function AppHeader({ action = "none" }: AppHeaderProps) {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
    if (isSigningOut) {
      return;
    }

    setIsSigningOut(true);
    setError(null);

    try {
      const result = await postJson<OkResponse>("/api/auth/logout");

      if (!result.ok) {
        setError("We couldn’t sign you out. Please try again.");
        return;
      }

      router.replace("/login");
      router.refresh();
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }

      setError(friendlyError(caughtError));
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b-2 border-plum/85 bg-butter/95 shadow-[0_3px_0_rgba(67,36,63,0.07)] backdrop-blur-md">
      <div className="mx-auto flex h-[4.75rem] max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          aria-label="Lianxi home"
          className="rounded-xl transition-transform duration-150 hover:-translate-y-0.5"
        >
          <BrandLockup />
        </Link>

        {action === "signIn" ? (
          <Link
            href="/login"
            className={buttonStyles("secondary", "min-h-10 px-4 py-1.5 text-xs")}
          >
            Sign in
          </Link>
        ) : null}

        {action === "signOut" ? (
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/stats"
              aria-label="Stats"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-extrabold text-plum transition-colors hover:bg-cream/70"
            >
              <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
                <path d="M4 16V9M8.5 16V5M13 16v-4M17.5 16V7" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
              </svg>
              <span className="hidden min-[520px]:inline">Stats</span>
            </Link>
            <Link
              href="/grammar"
              aria-label="Grammar library"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-extrabold text-plum transition-colors hover:bg-cream/70"
            >
              <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
                <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H9v12H5.5A1.5 1.5 0 0 0 4 17.5v-12Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
                <path d="M16 5.5A1.5 1.5 0 0 0 14.5 4H11v12h3.5A1.5 1.5 0 0 1 16 17.5v-12Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
              </svg>
              <span className="hidden min-[820px]:inline">Grammar</span>
            </Link>
            <Link
              href="/analyzer"
              aria-label="Text analyzer"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-extrabold text-plum transition-colors hover:bg-cream/70"
            >
              <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
                <path d="M4 3.5h8l4 4v9H4v-13Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
                <path d="M6.5 8.5h7M6.5 12h5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
              </svg>
              <span className="hidden min-[430px]:inline">Analyzer</span>
            </Link>
            <Link
              href="/studypad"
              aria-label="Studypad"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-extrabold text-plum transition-colors hover:bg-cream/70"
            >
              <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
                <path d="M6 4h8v12l-4-2.5L6 16V4Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
              </svg>
              <span className="hidden min-[620px]:inline">Studypad</span>
            </Link>
            <Link
              href="/search"
              aria-label="Search"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-extrabold text-plum transition-colors hover:bg-cream/70"
            >
              <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
                <circle cx="8.5" cy="8.5" r="5" stroke="currentColor" strokeWidth="1.7" />
                <path d="m12.5 12.5 4 4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
              </svg>
              <span className="hidden min-[400px]:inline">Search</span>
            </Link>
            <ScriptToggle />
            <ThemeToggle />
            <Button
              variant="secondary"
              className="min-h-10 px-3 py-1.5 text-xs"
              onClick={() => void signOut()}
              disabled={isSigningOut}
              aria-label={isSigningOut ? "Signing out" : "Sign out"}
            >
              {isSigningOut ? <Spinner /> : null}
              <span className="hidden min-[360px]:inline">
                {isSigningOut ? "Signing out…" : "Sign out"}
              </span>
              <span className="min-[360px]:hidden">{isSigningOut ? "…" : "Out"}</span>
            </Button>
          </div>
        ) : null}
      </div>

      {error ? (
        <div className="mx-auto max-w-6xl px-4 pb-3 sm:px-6">
          <p role="alert" className="text-right text-sm font-bold text-danger">
            {error}
          </p>
        </div>
      ) : null}
    </header>
  );
}
