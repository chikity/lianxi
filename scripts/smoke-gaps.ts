/**
 * Gap-coverage smoke test for endpoints the M1 quiz smoke does not cover:
 * search, term detail, settings, placement samples/onboarding, freeze/thaw,
 * quiz resume, audio-spike, and final DB sanity.
 *
 * Requires the full stack running (Postgres + content imported + app on
 * BASE_URL, default http://localhost:3100). Uses a fresh email user and exits
 * 0 on PASS / 1 on FAIL.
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
  console.log(`smoke-gaps against ${BASE_URL}`);
  const email = `smoke-gaps-${Date.now()}@lianxi.test`;

  // --- login (creates account + default schedules) ---
  const loginRes = await fetch(BASE_URL + "/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const cookie = cookieFrom(loginRes);
  check("login 200 + session cookie", loginRes.status === 200 && !!cookie);
  if (!cookie) throw new Error("no session cookie");

  const schedules = await api("GET", "/api/schedules", undefined, cookie);
  check(
    "GET /api/schedules 200",
    schedules.status === 200 && Array.isArray(schedules.json?.schedules),
    JSON.stringify(schedules.json).slice(0, 200),
  );
  const words = schedules.json?.schedules?.find(
    (s: any) => s.termType === "word",
  );
  const hanziSchedule = schedules.json?.schedules?.find(
    (s: any) => s.termType === "hanzi",
  );
  check("word + hanzi schedules present", !!words && !!hanziSchedule);
  if (!words || !hanziSchedule) {
    throw new Error("missing default schedules — was content imported?");
  }

  // --- 1. search ---
  const pinyinSearch = await api(
    "GET",
    `/api/search?q=${encodeURIComponent("zhongguo")}&type=word`,
    undefined,
    cookie,
  );
  const china = pinyinSearch.json?.results?.find(
    (r: any) => r.simplified === "中国",
  );
  check(
    "search q=zhongguo finds 中国",
    pinyinSearch.status === 200 && !!china,
    JSON.stringify(pinyinSearch.json).slice(0, 200),
  );

  const thankSearch = await api(
    "GET",
    `/api/search?q=${encodeURIComponent("thank")}&type=word`,
    undefined,
    cookie,
  );
  check(
    "search q=thank finds 谢谢",
    thankSearch.status === 200 &&
      thankSearch.json?.results?.some((r: any) => r.simplified === "谢谢"),
    JSON.stringify(thankSearch.json).slice(0, 200),
  );

  const strokeSearch = await api(
    "GET",
    "/api/search?q=5&type=hanzi",
    undefined,
    cookie,
  );
  check(
    "search q=5&type=hanzi returns stroke-count 5 results",
    strokeSearch.status === 200 &&
      (strokeSearch.json?.total ?? 0) > 0 &&
      strokeSearch.json?.results?.[0]?.strokeCount === 5,
    JSON.stringify(strokeSearch.json).slice(0, 200),
  );

  // --- 2. term detail ---
  if (!china) throw new Error("中国 not found — cannot test term detail");
  const wordTerm = await api(
    "GET",
    `/api/terms/word/${china.id}`,
    undefined,
    cookie,
  );
  check(
    "GET /api/terms/word/<id> has mastery array",
    wordTerm.status === 200 && Array.isArray(wordTerm.json?.mastery),
    JSON.stringify(wordTerm.json).slice(0, 200),
  );
  const missingWord = await api(
    "GET",
    "/api/terms/word/999999",
    undefined,
    cookie,
  );
  check("unknown word id → 404", missingWord.status === 404);

  // --- 3. settings round-trip ---
  const setTrue = await api(
    "POST",
    "/api/settings",
    { preferTraditional: true },
    cookie,
  );
  const statsTrue = await api("GET", "/api/stats", undefined, cookie);
  check(
    "settings on → stats preferTraditional true",
    setTrue.status === 200 &&
      setTrue.json?.ok === true &&
      statsTrue.json?.preferTraditional === true,
    JSON.stringify({ setTrue: setTrue.json, prefer: statsTrue.json?.preferTraditional }),
  );
  await api("POST", "/api/settings", { preferTraditional: false }, cookie);
  const statsFalse = await api("GET", "/api/stats", undefined, cookie);
  check(
    "settings off → stats preferTraditional false",
    statsFalse.json?.preferTraditional === false,
  );

  // --- 4. placement samples ---
  const samples = await api(
    "GET",
    "/api/onboarding/placement-samples",
    undefined,
    cookie,
  );
  const levels: any[] = samples.json?.levels ?? [];
  // The probe samples five words per distinct HSK level; the expected level
  // count comes from the DB — hardcoding it went stale once the content
  // import grew past HSK 3.
  const probePool = new pg.Pool({ connectionString: DB_URL });
  const distinctLevels = await probePool
    .query(
      "SELECT count(DISTINCT hsk_level) FROM words WHERE owner_user_id IS NULL",
    )
    .then((r) => Number(r.rows[0].count))
    .catch(() => 0);
  await probePool.end();
  check(
    "placement samples: every HSK level × 5 words",
    samples.status === 200 &&
      levels.length === distinctLevels &&
      levels.length > 0 &&
      levels.every(
        (level) => Array.isArray(level.words) && level.words.length === 5,
      ),
    JSON.stringify(levels.map((level) => level.words?.length)),
  );

  // --- 5. onboarding placement marks HSK1 words ---
  const complete = await api(
    "POST",
    "/api/onboarding/complete",
    { persona: "some", pace: "normal", placedLevel: 2 },
    cookie,
  );
  check(
    "onboarding complete marks words (marked > 0)",
    complete.status === 200 &&
      complete.json?.ok === true &&
      typeof complete.json?.marked === "number" &&
      complete.json.marked > 0,
    JSON.stringify(complete.json).slice(0, 200),
  );

  // --- 6. freeze / thaw ---
  const freeze = await api(
    "POST",
    `/api/schedules/${hanziSchedule.id}/freeze`,
    { frozen: true },
    cookie,
  );
  check(
    "freeze hanzi schedule",
    freeze.status === 200 &&
      freeze.json?.ok === true &&
      freeze.json?.frozen === true,
    JSON.stringify(freeze.json),
  );
  const frozenStart = await api(
    "POST",
    "/api/quiz/start",
    { scheduleId: hanziSchedule.id },
    cookie,
  );
  check("frozen schedule start → 409", frozenStart.status === 409);

  const thaw = await api(
    "POST",
    `/api/schedules/${hanziSchedule.id}/freeze`,
    { frozen: false },
    cookie,
  );
  check(
    "thaw hanzi schedule",
    thaw.status === 200 &&
      thaw.json?.ok === true &&
      thaw.json?.frozen === false,
    JSON.stringify(thaw.json),
  );
  const thawedStart = await api(
    "POST",
    "/api/quiz/start",
    { scheduleId: hanziSchedule.id },
    cookie,
  );
  check("thawed schedule start → 200", thawedStart.status === 200);
  if (thawedStart.json?.sessionId) {
    await api(
      "POST",
      "/api/quiz/finish",
      { sessionId: thawedStart.json.sessionId },
      cookie,
    );
  }

  // --- 7. resume an in-progress round ---
  const start = await api(
    "POST",
    "/api/quiz/start",
    { scheduleId: words.id },
    cookie,
  );
  const questions: any[] = start.json?.questions ?? [];
  check(
    "words quiz start has questions",
    start.status === 200 && questions.length > 0,
    JSON.stringify(start.json).slice(0, 200),
  );
  if (!start.json?.sessionId || questions.length === 0) {
    throw new Error("cannot test resume without a started round");
  }

  const firstQuestion = questions[0];
  const firstAnswer =
    firstQuestion.inputMode === "mc"
      ? (firstQuestion.options?.[0]?.id ?? "x")
      : "ma";
  const answered = await api(
    "POST",
    "/api/quiz/answer",
    {
      sessionId: start.json.sessionId,
      qid: firstQuestion.qid,
      answer: firstAnswer,
    },
    cookie,
  );
  check(
    "answer first question",
    answered.status === 200 && typeof answered.json?.correct === "boolean",
    JSON.stringify(answered.json).slice(0, 200),
  );

  const active = await api(
    "GET",
    `/api/quiz/active?scheduleId=${words.id}`,
    undefined,
    cookie,
  );
  const resumed: any[] = active.json?.questions ?? [];
  const activeTotal = active.json?.total;
  const activeDone = active.json?.doneCount;

  check(
    "resume active:true",
    active.status === 200 && active.json?.active === true,
    JSON.stringify(active.json).slice(0, 200),
  );
  check(
    "resume total matches started round",
    activeTotal === questions.length,
    `got ${activeTotal}, want ${questions.length}`,
  );
  check(
    "resume doneCount is 0 or 1",
    activeDone === 0 || activeDone === 1,
    `got ${activeDone}`,
  );
  check(
    "resume list length coherent",
    Array.isArray(resumed) &&
      (resumed.length === activeTotal ||
        resumed.length === activeTotal - activeDone),
    `questions=${resumed.length} total=${activeTotal} done=${activeDone}`,
  );
  check(
    "resume questions do not leak correctOptionId",
    resumed.every((q: any) => !("correctOptionId" in q)),
  );

  if (answered.json?.correct) {
    check(
      "correct first answer counts as done and is absent",
      activeDone >= 1 && !resumed.some((q) => q.qid === firstQuestion.qid),
      JSON.stringify({ activeDone, returned: resumed.map((q) => q.qid) }),
    );
  } else {
    check(
      "wrong first answer is not done and returns",
      activeDone === 0 && resumed.some((q) => q.qid === firstQuestion.qid),
      JSON.stringify({ activeDone, returned: resumed.map((q) => q.qid) }),
    );
  }

  const finish = await api(
    "POST",
    "/api/quiz/finish",
    { sessionId: start.json.sessionId },
    cookie,
  );
  check("finish resumed session", finish.status === 200 && finish.json?.ok === true);

  // --- 8. audio spike ---
  const audio = await api("GET", "/api/audio-spike", undefined, cookie);
  const audioEntries =
    audio.json?.entries && typeof audio.json.entries === "object"
      ? Object.keys(audio.json.entries).length
      : 0;
  check(
    "audio-spike enabled with ≥8 entries",
    audio.status === 200 && audio.json?.enabled === true && audioEntries >= 8,
    JSON.stringify({ enabled: audio.json?.enabled, entries: audioEntries }),
  );

  // --- 9. DB sanity ---
  console.log("  db checks:");
  const pool = new pg.Pool({ connectionString: DB_URL });
  try {
    const user = await pool.query(
      "select id, onboarding_completed_at from users where email = $1",
      [email],
    );
    const userId = user.rows[0]?.id as number | undefined;
    check("smoke user exists", !!userId);
    check(
      "users.onboarding_completed_at set",
      !!userId && user.rows[0]?.onboarding_completed_at !== null,
    );

    if (userId) {
      const placement = await pool.query(
        `select count(*)::int as n
           from mastery_states ms
           join words w on w.id = ms.term_id
          where ms.user_id = $1
            and ms.term_type = 'word'
            and w.hsk_level = 1
            and ms.level = 6
            and ms.introduced_at is null`,
        [userId],
      );
      check(
        "placement mastery rows exist (HSK1, level 6, introduced_at NULL)",
        (placement.rows[0]?.n ?? 0) > 0,
        `got ${placement.rows[0]?.n}`,
      );

      const placementBad = await pool.query(
        `select count(*)::int as n
           from mastery_states ms
           join words w on w.id = ms.term_id
          where ms.user_id = $1
            and ms.term_type = 'word'
            and w.hsk_level = 1
            and (ms.level <> 6 or ms.introduced_at is not null)`,
        [userId],
      );
      check(
        "all HSK1 placement rows are level 6 / not introduced",
        (placementBad.rows[0]?.n ?? -1) === 0,
        `bad rows: ${placementBad.rows[0]?.n}`,
      );

      const mastery = await pool.query(
        "select count(*)::int as n from mastery_states where user_id = $1",
        [userId],
      );
      check(
        "mastery rows written for smoke user",
        (mastery.rows[0]?.n ?? 0) > 0,
        `got ${mastery.rows[0]?.n}`,
      );
    }
  } finally {
    await pool.end();
  }

  console.log("");
  if (failures.length) {
    console.log(`FAIL (${failures.length})`);
    process.exit(1);
  }
  console.log("PASS — gap coverage verified end to end");
}

main().catch((err) => {
  console.error("smoke-gaps crashed:", err);
  process.exit(1);
});
