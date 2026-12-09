import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { users } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";

const settingsSchema = z.object({
  preferTraditional: z.boolean(),
});

export async function POST(request: Request) {
  let user;
  try {
    user = await requireUser();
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

  const parsed = settingsSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid settings payload" },
      { status: 400 },
    );
  }

  await db
    .update(users)
    .set({ preferTraditional: parsed.data.preferTraditional })
    .where(eq(users.id, user.id));

  return NextResponse.json({ ok: true });
}
