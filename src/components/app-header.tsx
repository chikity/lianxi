"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { friendlyError, isUnauthorized, postJson } from "@/components/api";
import type { OkResponse } from "@/components/api-types";
import { BrandLockup } from "@/components/brand";
import { Button, buttonStyles, Spinner } from "@/components/button";
import { ScriptToggle } from "@/components/script-toggle";
import { ThemeToggle } from "@/components/theme-toggle";

interface AppHeaderProps {
  action?: "signIn" | "signOut" | "none";
}

const NAV_ITEMS = [
  {
    href: "/stats",
    label: "Stats",
    ariaLabel: "Stats",
    icon: (
      <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
        <path d="M4 16V9M8.5 16V5M13 16v-4M17.5 16V7" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
      </svg>
    ),
  },
  {
    href: "/grammar",
    label: "Grammar",
    ariaLabel: "Grammar library",
    icon: (
      <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
        <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H9v12H5.5A1.5 1.5 0 0 0 4 17.5v-12Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
        <path d="M16 5.5A1.5 1.5 0 0 0 14.5 4H11v12h3.5A1.5 1.5 0 0 1 16 17.5v-12Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    href: "/analyzer",
    label: "Analyzer",
    ariaLabel: "Text analyzer",
    icon: (
      <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
        <path d="M4 3.5h8l4 4v9H4v-13Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
        <path d="M6.5 8.5h7M6.5 12h5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    href: "/studypad",
    label: "Studypad",
    ariaLabel: "Studypad",
    icon: (
      <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
        <path d="M6 4h8v12l-4-2.5L6 16V4Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    href: "/search",
    label: "Search",
    ariaLabel: "Search",
    icon: (
      <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
        <circle cx="8.5" cy="8.5" r="5" stroke="currentColor" strokeWidth="1.7" />
        <path d="m12.5 12.5 4 4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
      </svg>
    ),
  },
];

export function AppHeader({ action = "none" }: AppHeaderProps) {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!moreOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMoreOpen(false);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [moreOpen]);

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
      <div className="mx-auto flex h-[4.75rem] max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
        <Link
          href="/"
          aria-label="Lianxi home"
          className="shrink-0 rounded-xl transition-transform duration-150 hover:-translate-y-0.5"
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
          <div className="flex min-w-0 items-center gap-1 sm:gap-2">
            <nav aria-label="Primary" className="hidden items-center gap-0.5 sm:flex">
              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={item.ariaLabel}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-extrabold text-plum transition-colors hover:bg-cream/70"
                >
                  {item.icon}
                  <span className="hidden lg:inline">{item.label}</span>
                </Link>
              ))}
            </nav>

            <div className="relative sm:hidden">
              <button
                type="button"
                aria-label="More navigation"
                aria-expanded={moreOpen}
                aria-controls="header-more-menu"
                title="More"
                onClick={() => setMoreOpen((open) => !open)}
                className="inline-flex size-10 items-center justify-center rounded-lg border-2 border-plum bg-cream text-lg font-black leading-none text-plum shadow-[2px_2px_0_var(--plum)] transition-transform hover:-translate-y-px"
              >
                <span aria-hidden="true">⋯</span>
              </button>

              {moreOpen ? (
                <div
                  id="header-more-menu"
                  className="absolute right-0 top-[calc(100%+0.55rem)] z-50 w-64 rounded-[16px_20px_14px_18px] border-2 border-plum bg-cream p-3 shadow-[4px_5px_0_var(--plum)]"
                >
                  <p className="px-2 pb-2 font-note text-[9px] font-semibold tracking-[0.08em] text-plum-soft">
                    THE CLUB DIRECTORY
                  </p>
                  <nav aria-label="More navigation">
                    <ul className="grid gap-1">
                      {NAV_ITEMS.map((item) => (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            aria-label={item.ariaLabel}
                            onClick={() => setMoreOpen(false)}
                            className="flex min-h-10 items-center gap-3 rounded-[9px_12px_8px_11px] px-2.5 text-sm font-extrabold text-plum transition-colors hover:bg-butter-light"
                          >
                            {item.icon}
                            <span>{item.label}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </nav>
                  <div className="my-2 border-t border-dashed border-plum/25" />
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      void signOut();
                    }}
                    disabled={isSigningOut}
                    className="flex min-h-10 w-full items-center gap-3 rounded-[9px_12px_8px_11px] px-2.5 text-sm font-extrabold text-plum transition-colors hover:bg-butter-light disabled:opacity-60"
                  >
                    <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
                      <path d="M8 4H4v12h4M11 7l3 3-3 3M14 10H7" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
                    </svg>
                    <span>{isSigningOut ? "Signing out…" : "Sign out"}</span>
                  </button>
                </div>
              ) : null}
            </div>

            <ScriptToggle />
            <ThemeToggle />

            <Button
              variant="secondary"
              className="hidden min-h-10 px-3 py-1.5 text-xs sm:inline-flex"
              onClick={() => void signOut()}
              disabled={isSigningOut}
              aria-label={isSigningOut ? "Signing out" : "Sign out"}
              title={isSigningOut ? "Signing out" : "Sign out"}
            >
              {isSigningOut ? (
                <Spinner />
              ) : (
                <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 20 20">
                  <path d="M8 4H4v12h4M11 7l3 3-3 3M14 10H7" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
                </svg>
              )}
              <span className="hidden lg:inline">
                {isSigningOut ? "Signing out…" : "Sign out"}
              </span>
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
