import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/db";
import { qaCases } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";

const createSchema = z.object({
  section: z.string().trim().max(80).optional(),
  title: z.string().trim().min(1).max(300),
  expected: z.string().trim().min(1).max(2000),
});

export async function POST(request: Request) {
  try {
    await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid QA case payload" },
      { status: 400 },
    );
  }

  const [created] = await db
    .insert(qaCases)
    .values({
      section: parsed.data.section || "Unsorted",
      title: parsed.data.title,
      expected: parsed.data.expected,
      builtin: false,
    })
    .returning({
      id: qaCases.id,
      section: qaCases.section,
      title: qaCases.title,
      expected: qaCases.expected,
      builtin: qaCases.builtin,
    });

  if (!created) {
    return NextResponse.json(
      { error: "could not create QA case" },
      { status: 500 },
    );
  }

  return NextResponse.json({
    case: { ...created, status: null, notes: "", automated: false },
  });
}
