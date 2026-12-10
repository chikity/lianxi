import { NextResponse } from "next/server";

import { isAuthError, requireUser } from "@/lib/auth";
import {
  ensureQaSeeded,
  loadAutomatedSummary,
  loadQaCases,
} from "@/lib/qa";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  await ensureQaSeeded();

  const includeAutomated =
    new URL(request.url).searchParams.get("include") === "automated";

  const [cases, automated] = await Promise.all([
    loadQaCases(includeAutomated),
    loadAutomatedSummary(),
  ]);

  return NextResponse.json({ cases, automated });
}
