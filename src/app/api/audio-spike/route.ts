import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

import { isAuthError, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const MANIFEST_PATH = path.join(
  process.cwd(),
  "public",
  "audio",
  "spike",
  "manifest.json",
);

function isMissingFile(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "ENOENT"
  );
}

/**
 * Audio-spike slot (infrastructure only): expose the local spike manifest when
 * it exists; otherwise report the feature as disabled.
 */
export async function GET() {
  try {
    await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  try {
    const raw = await readFile(MANIFEST_PATH, "utf8");
    const entries: unknown = JSON.parse(raw);
    return NextResponse.json({ enabled: true, entries });
  } catch (error) {
    if (isMissingFile(error)) {
      return NextResponse.json({ enabled: false, entries: {} });
    }
    throw error;
  }
}
