import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { users } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";

const THEME_COOKIE = "lianxi_theme";

const settingsSchema = z
  .object({
    preferTraditional: z.boolean().optional(),
    theme: z.enum(["light", "dark", "system"]).optional(),
  })
  .refine(
    (value) =>
      value.preferTraditional !== undefined || value.theme !== undefined,
    { message: "no settings provided" },
  );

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

  const updates: { preferTraditional?: boolean; theme?: string } = {};
  if (parsed.data.preferTraditional !== undefined) {
    updates.preferTraditional = parsed.data.preferTraditional;
  }
  if (parsed.data.theme !== undefined) {
    updates.theme = parsed.data.theme;
  }

  await db
    .update(users)
    .set(updates)
    .where(eq(users.id, user.id));

  if (parsed.data.theme !== undefined) {
    // Cookie first (the pre-paint script reads it); the DB row is the durable
    // cross-device value.
    const store = await cookies();
    store.set(THEME_COOKIE, parsed.data.theme, {
      path: "/",
      maxAge: 365 * 24 * 60 * 60,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }

  return NextResponse.json({ ok: true });
}
