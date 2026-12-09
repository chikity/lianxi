"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { friendlyError, isUnauthorized, postJson } from "@/components/api";
import type { OkResponse } from "@/components/api-types";
import { BrandLockup } from "@/components/brand";
import { Button, Spinner } from "@/components/button";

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
    <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-stone-50/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          aria-label="Lianxi home"
          className="rounded-lg transition-opacity hover:opacity-80"
        >
          <BrandLockup />
        </Link>

        {action === "signIn" ? (
          <Link
            href="/login"
            className="rounded-lg px-3 py-2 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100/70 hover:text-emerald-950"
          >
            Sign in
          </Link>
        ) : null}

        {action === "signOut" ? (
          <Button
            variant="ghost"
            className="min-h-10 px-3"
            onClick={() => void signOut()}
            disabled={isSigningOut}
          >
            {isSigningOut ? <Spinner /> : null}
            {isSigningOut ? "Signing out…" : "Sign out"}
          </Button>
        ) : null}
      </div>

      {error ? (
        <div className="mx-auto max-w-6xl px-4 pb-3 sm:px-6">
          <p role="alert" className="text-right text-sm text-rose-700">
            {error}
          </p>
        </div>
      ) : null}
    </header>
  );
}
