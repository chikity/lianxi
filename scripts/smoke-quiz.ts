/**
 * End-to-end smoke test for the M1 walking skeleton.
 *
 * Requires the full stack running: `docker compose up -d` (Postgres),
 * content imported (`npm run content:import`), and `npm run dev` (or
 * `npm run build && npm start`) on BASE_URL (default http://localhost:3000).
 *
 * Verifies the mastery-SRS loop against a fresh user:
 *   login → schedules → quiz start → answer every question once →
 *   one duplicate attempt (must not double-apply mastery) → finish,
 * then asserts DB state (mastery rows, question logs) directly.
 *
 * Exits 0 on PASS, 1 on FAIL with details.
 */
import "dotenv/config";
import pg from "pg";

const BASE_URL = process.env.SMOKE_BASE_URL ?? "http://localhost:3100";
const DB_URL =
  process.env.DATABASE_URL ?? "postgres://lianxi:lianxi@localhost:5432/lianxi";

const failures: string[] = [];
function check(label: string, ok: boolean, detail?: string) {
  if (ok) {
    console.log(`  ✓ ${label}`);
  } else {
    failures.push(`${label}${detail ? ` — ${detail}` : ""}`);
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

async function api(
  method: string,
  path: string,
  body: unknown,
  cookie?: string,
): Promise<{ status: number; json: any }> {
  const res = await fetch(BASE_URL + path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

function cookieFrom(res: Response): string | undefined {
  const setCookies = res.headers.getSetCookie?.() ?? [];
  const session = setCookies.find((c) => c.startsWith("lianxi_session="));
  return session?.split(";")[0];
}

async function main() {
  console.log(`smoke against ${BASE_URL}`);
  const email = `smoke-${Date.now()}@lianxi.test`;

  // --- login (creates account + default schedules) ---
  const loginRes = await fetch(BASE_URL + "/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const cookie = cookieFrom(loginRes);
  check("login 200 + session cookie", loginRes.status === 200 && !!cookie);

  // --- schedules ---
  const schedules = await api("GET", "/api/schedules", undefined, cookie);
  check(
    "GET /api/schedules 200 with ≥1 schedule",
    schedules.status === 200 &&
      Array.isArray(schedules.json?.schedules) &&
      schedules.json.schedules.length >= 1,
    JSON.stringify(schedules.json).slice(0, 200),
  );
  const words = schedules.json?.schedules?.find(
    (s: any) => s.termType === "word",
  );
  check("word schedule present", !!words);
  if (!words) throw new Error("no word schedule — was content imported?");

  // --- start a quiz ---
  const start = await api(
    "POST",
    "/api/quiz/start",
    { scheduleId: words.id },
    cookie,
  );
  check("quiz start 200", start.status === 200);
  const sessionId: number | undefined = start.json?.sessionId;
  const questions: any[] = start.json?.questions ?? [];
  check("queue has questions", Array.isArray(questions) && questions.length > 0);
  check(
    "correctOptionId NOT leaked to client",
    questions.every((q) => !("correctOptionId" in q)),
  );

  // --- answer every question once (first attempts) ---
  let firstAttempts = 0;
  const answers: { qid: string; correct: boolean }[] = [];
  for (const q of questions) {
    const answer =
      q.inputMode === "mc" ? (q.options?.[0]?.id ?? "x") : "ma";
    const res = await api(
      "POST",
      "/api/quiz/answer",
      { sessionId, qid: q.qid, answer },
      cookie,
    );
    const ok =
      res.status === 200 &&
      typeof res.json?.correct === "boolean" &&
      res.json?.firstAttempt === true &&
      res.json?.correctAnswer?.simplified &&
      Array.isArray(res.json?.correctAnswer?.tones) &&
      Array.isArray(res.json?.correctAnswer?.definitions);
    check(`answer ${q.qid.slice(0, 8)} shape ok`, ok, JSON.stringify(res.json).slice(0, 200));
    if (ok) {
      firstAttempts++;
      answers.push({ qid: q.qid, correct: res.json.correct });
    }
  }
  check("all first attempts graded", firstAttempts === questions.length);

  // --- duplicate attempt must NOT double-apply mastery ---
  const dup = await api(
    "POST",
    "/api/quiz/answer",
    { sessionId, qid: questions[0].qid, answer: "ma" },
    cookie,
  );
  check(
    "duplicate attempt answered, firstAttempt=false",
    dup.status === 200 && dup.json?.firstAttempt === false,
  );

  // --- finish ---
  const finish = await api(
    "POST",
    "/api/quiz/finish",
    { sessionId },
    cookie,
  );
  check("finish ok", finish.status === 200 && finish.json?.ok === true);

  // --- DB assertions ---
  console.log("  db checks:");
  const pool = new pg.Pool({ connectionString: DB_URL });
  try {
    const user = await pool.query("select id from users where email = $1", [
      email,
    ]);
    const userId = user.rows[0]?.id as number;
    check("user row exists", !!userId);

    const logs = await pool.query(
      "select count(*)::int as n from question_logs where user_id = $1 and session_id = $2",
      [userId, sessionId],
    );
    check(
      "question_logs ≥ answered count (re-attempt logged)",
      (logs.rows[0]?.n ?? 0) >= questions.length + 1,
      `got ${logs.rows[0]?.n}`,
    );

    const mastery = await pool.query(
      "select term_id, vector, level, introduced_at, correct_count, wrong_count from mastery_states where user_id = $1",
      [userId],
    );
    check(
      "one mastery row per quizzed term",
      mastery.rows.length === questions.length,
      `got ${mastery.rows.length}, want ${questions.length}`,
    );
    check(
      "every row introduced_at set",
      mastery.rows.every((r: any) => r.introduced_at !== null),
    );
    check(
      "exactly one graded attempt per row (no double-apply)",
      mastery.rows.every(
        (r: any) => r.correct_count + r.wrong_count === 1,
      ),
    );

    // level must match the log outcomes: correct → 1, wrong → 0 (started at 0)
    const byTerm = new Map<number, boolean>();
    for (const a of answers) {
      const q = questions.find((x: any) => x.qid === a.qid);
      if (q) byTerm.set(q.termId ?? -1, a.correct);
    }
    // question payload does not carry termId — fall back: any row at level 1 ⇒ some MC guess was right
    const levels = mastery.rows.map((r: any) => r.level);
    const anyCorrect = answers.some((a) => a.correct);
    check(
      "levels ∈ {0,1} and ≥1 correct row iff a correct answer occurred",
      levels.every((l: number) => l === 0 || l === 1) &&
        (levels.some((l: number) => l === 1) === anyCorrect),
      `levels=[${levels.join(",")}] anyCorrect=${anyCorrect}`,
    );
  } finally {
    await pool.end();
  }

  console.log("");
  if (failures.length) {
    console.log(`FAIL (${failures.length})`);
    process.exit(1);
  }
  console.log("PASS — M1 skeleton loop verified end to end");
}

main().catch((err) => {
  console.error("smoke crashed:", err);
  process.exit(1);
});
