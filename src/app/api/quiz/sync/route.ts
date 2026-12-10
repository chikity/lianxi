import { NextResponse } from "next/server";
import { z } from "zod";

import { isAuthError, requireUser } from "@/lib/auth";

import { POST as answerPost } from "../answer/route";
import { POST as finishPost } from "../finish/route";

const answerEvent = z.object({
  type: z.literal("answer"),
  sessionId: z.number().int().positive(),
  qid: z.string().min(1),
  answer: z.string(),
  answeredAt: z.string().optional(),
});

const finishEvent = z.object({
  type: z.literal("finish"),
  sessionId: z.number().int().positive(),
  finishedAt: z.string().optional(),
});

const syncSchema = z.object({
  events: z.array(z.union([answerEvent, finishEvent])).max(2_000),
});

function internalRequest(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/**
 * Replay the client outbox through the EXISTING answer/finish handlers, in
 * order. The snapshot's answered flags provide natural idempotency: a replayed
 * answer becomes a firstAttempt=false no-op for mastery. Due dates and XP are
 * recomputed server-side (the server histogram is the source of truth).
 */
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

  const parsed = syncSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid sync payload" },
      { status: 400 },
    );
  }

  const results: { status: "applied" | "noop" }[] = [];

  for (const event of parsed.data.events) {
    if (event.type === "answer") {
      const response = await answerPost(
        internalRequest("/api/quiz/answer", {
          sessionId: event.sessionId,
          qid: event.qid,
          answer: event.answer,
        }),
      );

      if (response.ok) {
        const body = (await response.json()) as { firstAttempt?: unknown };
        results.push({
          status: body.firstAttempt === true ? "applied" : "noop",
        });
      } else {
        results.push({ status: "noop" });
      }
      continue;
    }

    const response = await finishPost(
      internalRequest("/api/quiz/finish", { sessionId: event.sessionId }),
    );
    results.push({ status: response.ok ? "applied" : "noop" });
  }

  return NextResponse.json({ results });
}
