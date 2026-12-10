import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { isAuthError, requireUser } from "@/lib/auth";
import { PENDING_COOKIE } from "@/lib/offline-store";

export const dynamic = "force-dynamic";

/**
 * Testability/debug surface: the client mirrors its IndexedDB outbox length
 * into the `lianxi_pending` cookie. The actual queue lives on the device.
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

  const store = await cookies();
  const raw = store.get(PENDING_COOKIE)?.value ?? "0";
  const pending = Number.parseInt(raw, 10);

  return NextResponse.json({
    pending: Number.isFinite(pending) && pending > 0 ? pending : 0,
  });
}
