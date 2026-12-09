"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { friendlyError, getJson, isUnauthorized } from "@/components/api";
import type { SearchResponse } from "@/components/api-types";
import { Spinner } from "@/components/button";
import { TermSheet } from "@/components/term-sheet/term-sheet";
import type { TermReference } from "@/components/term-sheet/types";

interface WordDetailsButtonProps {
  simplified: string;
  className?: string;
}

export function WordDetailsButton({
  simplified,
  className = "",
}: WordDetailsButtonProps) {
  const router = useRouter();
  const [term, setTerm] = useState<TermReference | null>(null);
  const [isResolving, setIsResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeSheet = useCallback(() => setTerm(null), []);

  async function openDetails() {
    if (isResolving) return;

    setIsResolving(true);
    setError(null);

    try {
      const query = new URLSearchParams({
        q: simplified,
        type: "word",
        page: "1",
      });
      const result = await getJson<SearchResponse>(`/api/search?${query.toString()}`);
      const match = result.results.find(
        (candidate) =>
          "simplified" in candidate && candidate.simplified === simplified,
      );

      if (!match || !("simplified" in match)) {
        setError("This word’s details page isn’t available yet.");
        return;
      }

      setTerm({ type: "word", id: match.id });
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }

      setError(friendlyError(caughtError));
    } finally {
      setIsResolving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        lang="zh-CN"
        aria-label="Word details"
        aria-busy={isResolving}
        title="Open word details"
        onClick={() => void openDetails()}
        disabled={isResolving}
        className={`group inline-flex max-w-full items-baseline gap-2 break-words rounded-md text-left font-hanzi font-medium text-plum disabled:cursor-wait ${className}`}
      >
        <span className="border-b-2 border-dotted border-plum/35 transition-colors group-hover:border-tangerine">
          {simplified}
        </span>
        {isResolving ? (
          <Spinner className="size-4 shrink-0" />
        ) : (
          <span aria-hidden="true" className="shrink-0 font-sans text-sm text-tangerine transition-transform duration-150 group-hover:rotate-12">
            ✳
          </span>
        )}
      </button>
      {error ? (
        <span role="alert" className="mt-2 block font-sans text-xs font-bold leading-5 text-danger">
          {error}
        </span>
      ) : null}
      <TermSheet term={term} onClose={closeSheet} />
    </>
  );
}
