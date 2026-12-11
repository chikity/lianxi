import { NextResponse } from "next/server";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import {
  hanzi,
  quizSessions,
  schedules,
  sentences,
  users,
  words,
} from "@/db/schema";
import { isAuthError, requireUser } from "@/lib/auth";
import { holidayDaysOf } from "@/lib/quiz/holidays";
import { activateNextVector, recordAttempt } from "@/lib/quiz/mastery";
import { parseQuestionQueue } from "@/lib/quiz/questions";
import {
  loadExampleSentencesForWords,
  type SentenceView,
} from "@/lib/quiz/sentences";
import { gradePinyin, tonesOf } from "@/lib/srs";

const answerSchema = z.object({
  sessionId: z.number().int().positive(),
  qid: z.string().min(1),
  answer: z.string(),
});

type AnswerInfo = {
  simplified: string;
  traditional: string;
  pinyinMarked: string;
  tones: number[];
  definitions: string[];
  exampleSentences: SentenceView[];
};

/**
 * `gradePinyin` is specified to return a boolean. Accept an object-shaped
 * result too so we stay robust to the concurrently written engine's exact
 * return type without resorting to `any`.
 */
function isGradeCorrect(result: unknown): boolean {
  if (typeof result === "boolean") return result;
  if (result !== null && typeof result === "object" && "correct" in result) {
    return (result as { correct?: unknown }).correct === true;
  }
  return false;
}

/**
 * Handwriting answers arrive as JSON `{ "mistakes": number }`. M4 strictness:
 * correct when mistakes <= 2; malformed payloads are wrong.
 */
function gradeWriteAnswer(raw: string): boolean {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && "mistakes" in parsed) {
      const mistakes = (parsed as { mistakes?: unknown }).mistakes;
      if (typeof mistakes === "number" && Number.isFinite(mistakes)) {
        return mistakes <= 2;
      }
    }
  } catch {
    // Invalid JSON: wrong answer.
  }
  return false;
}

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

  const parsed = answerSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid answer payload" },
      { status: 400 },
    );
  }

  const { sessionId, qid, answer } = parsed.data;

  const [session] = await db
    .select({
      id: quizSessions.id,
      queue: quizSessions.queue,
      status: quizSessions.status,
      scheduleId: quizSessions.scheduleId,
      settings: schedules.settings,
    })
    .from(quizSessions)
    .innerJoin(schedules, eq(schedules.id, quizSessions.scheduleId))
    .where(
      and(
        eq(quizSessions.id, sessionId),
        eq(quizSessions.userId, user.id),
        eq(schedules.userId, user.id),
      ),
    )
    .limit(1);

  if (!session) {
    return NextResponse.json({ error: "session not found" }, { status: 404 });
  }
  if (session.status !== "active") {
    return NextResponse.json(
      { error: "session is not active" },
      { status: 409 },
    );
  }

  // Loaded once here and reused for this answer's due-date placement.
  const holidayDays = holidayDaysOf(session.settings);

  // jsonb is typed unknown[]; narrow through the guard in questions.ts.
  const queue = parseQuestionQueue(session.queue);
  const question = queue.find((entry) => entry.qid === qid);
  if (!question) {
    return NextResponse.json({ error: "question not found" }, { status: 404 });
  }

  const now = new Date();
  const firstAttempt = !question.answered;

  let sourcePinyin: string | null = null;
  let answerInfo: AnswerInfo;

  if (question.termType === "word") {
    const [word] = await db
      .select()
      .from(words)
      .where(
        and(
          eq(words.id, question.termId),
          or(isNull(words.ownerUserId), eq(words.ownerUserId, user.id)),
        ),
      )
      .limit(1);
    if (!word) {
      return NextResponse.json({ error: "term not found" }, { status: 404 });
    }
    sourcePinyin = word.pinyinNum;
    const exampleMap = await loadExampleSentencesForWords(
      user.id,
      [word.id],
      2,
    );
    answerInfo = {
      simplified: word.simplified,
      traditional: word.traditional,
      pinyinMarked: word.pinyinMarked,
      tones: word.tones,
      definitions: word.definitions,
      exampleSentences: exampleMap.get(word.id) ?? [],
    };
  } else if (question.termType === "sentence") {
    const [sentence] = await db
      .select()
      .from(sentences)
      .where(eq(sentences.sid, question.termId))
      .limit(1);
    if (!sentence) {
      return NextResponse.json({ error: "term not found" }, { status: 404 });
    }
    sourcePinyin = null;
    answerInfo = {
      simplified: sentence.chinese,
      traditional: sentence.traditional,
      pinyinMarked: sentence.pinyinMarked,
      tones: [],
      definitions: [sentence.translationEn],
      exampleSentences: [],
    };
  } else {
    const [term] = await db
      .select()
      .from(hanzi)
      .where(eq(hanzi.id, question.termId))
      .limit(1);
    if (!term) {
      return NextResponse.json({ error: "term not found" }, { status: 404 });
    }
    const reading = term.readings[0];
    sourcePinyin = reading?.pinyinNum ?? null;
    answerInfo = {
      simplified: term.char,
      traditional: term.traditional ?? term.char,
      pinyinMarked: reading?.pinyinMarked ?? "",
      tones: reading ? tonesOf(reading.pinyinNum) : [],
      definitions: term.meanings,
      exampleSentences: [],
    };
  }

  let correct: boolean;
  if (question.inputMode === "mc") {
    correct =
      question.correctOptionId !== undefined &&
      answer === question.correctOptionId;
  } else if (question.inputMode === "write") {
    correct = gradeWriteAnswer(answer);
  } else {
    const graded: unknown = sourcePinyin
      ? gradePinyin(answer, sourcePinyin)
      : false;
    correct = isGradeCorrect(graded);
  }

  const attempt = await recordAttempt({
    userId: user.id,
    termType: question.termType,
    termId: question.termId,
    vector: question.vector,
    correct,
    given: answer,
    answeredAt: now,
    sessionId: session.id,
    firstAttempt,
    holidayDays,
  });

  // Secondary-vector activation: reaching level 2 introduces the next vector.
  if (firstAttempt && attempt.masteryAfter >= 2) {
    await activateNextVector({
      userId: user.id,
      scheduleId: session.scheduleId,
      termType: question.termType,
      termId: question.termId,
      vector: question.vector,
      now,
    });
  }

  // First correct attempts earn XP (+5). Wrong answers and re-asks do not.
  if (firstAttempt && correct) {
    await db
      .update(users)
      .set({ xp: sql`${users.xp} + 5` })
      .where(eq(users.id, user.id));
  }

  // Mark answered after processing so repeat answers don't re-apply mastery.
  const updatedQueue = queue.map((entry) =>
    entry.qid === qid ? { ...entry, answered: true } : entry,
  );
  await db
    .update(quizSessions)
    .set({ queue: updatedQueue })
    .where(
      and(
        eq(quizSessions.id, session.id),
        eq(quizSessions.userId, user.id),
      ),
    );

  return NextResponse.json({
    correct,
    firstAttempt,
    correctAnswer: answerInfo,
  });
}
