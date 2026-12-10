import { NextResponse } from "next/server";

import { isAuthError, requireUser } from "@/lib/auth";
import { buildQaMarkdown, ensureQaSeeded, loadQaCases } from "@/lib/qa";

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
  const markdown = buildQaMarkdown(cases);

  return new NextResponse(markdown, {
    status: 200,
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "content-disposition": 'attachment; filename="manual-qa-findings.md"',
    },
  });
}
