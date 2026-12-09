import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { SESSION_COOKIE, SESSION_TTL_MS } from "@/lib/auth";
import { ensureSchedules } from "@/lib/bootstrap";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(3),
});

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid email" }, { status: 400 });
  }

  const email = parsed.data.email;

  let user = (
    await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.email, email))
      .limit(1)
  )[0];

  if (!user) {
    const inserted = await db
      .insert(users)
      .values({ email })
      .onConflictDoNothing()
      .returning({ id: users.id, email: users.email });

    if (inserted[0]) {
      user = inserted[0];
    } else {
      // Lost a race with a concurrent login for the same email.
      user = (
        await db
          .select({ id: users.id, email: users.email })
          .from(users)
          .where(eq(users.email, email))
          .limit(1)
      )[0];
    }
  }

  if (!user) {
    return NextResponse.json(
      { error: "could not create user" },
      { status: 500 },
    );
  }

  // Idempotent: creates any missing default schedules (including tones) and
  // backfills terms imported since the last login.
  await ensureSchedules(user.id);

  const token = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    token,
    userId: user.id,
    expiresAt,
  });

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
    secure: process.env.NODE_ENV === "production",
  });

  return NextResponse.json({ ok: true });
}
