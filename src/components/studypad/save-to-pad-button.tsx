"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import {
  friendlyError,
  getJson,
  isUnauthorized,
  postJson,
} from "@/components/api";
import type {
  StudyPadResponse,
  StudyPadTermType,
  StudyPadToggleResponse,
} from "@/components/api-types";
import { Button, Spinner } from "@/components/button";

export function SaveToPadButton({
  termType,
  termId,
}: {
  termType: StudyPadTermType;
  termId: number;
}) {
  const router = useRouter();
  const [inPad, setInPad] = useState<boolean | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    void getJson<StudyPadResponse>("/api/studypad")
      .then((data) => {
        if (!active) return;
        setInPad(
          data.items.some(
            (item) => item.termType === termType && item.termId === termId,
          ),
        );
      })
      .catch((caughtError: unknown) => {
        if (!active) return;
        if (isUnauthorized(caughtError)) {
          router.replace("/login");
          return;
        }
        setError(friendlyError(caughtError));
      });

    return () => {
      active = false;
    };
  }, [router, termId, termType]);

  async function toggle() {
    if (isSaving || inPad === null) return;
    setIsSaving(true);
    setError(null);

    try {
      const result = await postJson<StudyPadToggleResponse>("/api/studypad", {
        termId,
        termType,
      });
      setInPad(result.inPad);
    } catch (caughtError) {
      if (isUnauthorized(caughtError)) {
        router.replace("/login");
        return;
      }
      setError(friendlyError(caughtError));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div>
      <Button
        variant="secondary"
        className="w-full"
        aria-pressed={inPad === true}
        disabled={isSaving || inPad === null}
        onClick={() => void toggle()}
      >
        {isSaving ? <Spinner /> : null}
        {inPad ? "In pad ✓" : "Save to pad"}
      </Button>
      {error ? (
        <p role="alert" className="mt-2 text-xs font-bold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
