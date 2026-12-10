import { NextResponse } from "next/server";

import { isAuthError, requireUser } from "@/lib/auth";
import { ensureQaSeeded, loadQaCases } from "@/lib/qa";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  await ensureQaSeeded();
  const cases = await loadQaCases();
  return NextResponse.json({ cases });
}
