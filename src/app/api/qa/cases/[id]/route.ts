import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { qaCases } from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireUser();
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    throw error;
  }

  const { id: rawId } = await context.params;
  const id = Number(rawId);
  if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: "case not found" }, { status: 404 });
  }

  const [existing] = await db
    .select({ id: qaCases.id, builtin: qaCases.builtin })
    .from(qaCases)
    .where(eq(qaCases.id, id))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "case not found" }, { status: 404 });
  }

  if (existing.builtin) {
    return NextResponse.json(
      { error: "built-in cases cannot be deleted" },
      { status: 403 },
    );
  }

  await db.delete(qaCases).where(eq(qaCases.id, id));
  return NextResponse.json({ ok: true });
}
