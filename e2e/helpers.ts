import "dotenv/config";
import { expect, type Page } from "@playwright/test";
import pg from "pg";

const DB_URL =
  process.env.DATABASE_URL ?? "postgres://lianxi:lianxi@localhost:5432/lianxi";

let pool: pg.Pool | null = null;
export function db(): pg.Pool {
  pool ??= new pg.Pool({ connectionString: DB_URL });
  return pool;
}

export type Schedule = {
  id: number;
  name: string;
  termType: "word" | "hanzi" | "sentence";
  frozen: boolean;
  holidayDays: string[];
  quizSize: number;
  newPerQuiz: number;
  maxNewPerDay: number;
  newTermOrder: "list" | "random" | "reverse";
  mixInMax: number;
  pace: "relaxed" | "normal" | "review_only";
  reviewsFirst: boolean;
};

export type SnapshotOption = { id: string; text: string };

export type SnapshotQuestion = {
  qid: string;
  prompt: string;
  options?: SnapshotOption[];
  correctOptionId?: string;
};

export type StartedQuiz = {
  sessionId: number;
  questions: {
    qid: string;
    termId: number;
    prompt: string;
    kind: string;
    options?: SnapshotOption[];
    introduction?: { simplified: string };
  }[];
};

let emailSeq = 0;

/** Login through the API so the cookie is on the browser context, then look up the user id. */
export async function loginFresh(
  page: Page,
  label: string,
): Promise<{ email: string; userId: number }> {
  emailSeq += 1;
  const email = `e2e-${label}-${Date.now()}-${emailSeq}@lianxi.test`;
  const response = await page.request.post("/api/auth/login", {
    data: { email },
  });
  if (!response.ok()) {
    throw new Error(
      `login failed (${response.status()}): ${await response.text()}`,
    );
  }

  const { rows } = await db().query(
    "select id from users where email = $1",
    [email],
  );
  const userId = rows[0]?.id as number | undefined;
  if (!userId) throw new Error(`user row not found for ${email}`);
  return { email, userId };
}

export async function completeOnboarding(
  page: Page,
  options: {
    persona?: "fresh" | "some" | "place";
    pace?: "relaxed" | "normal" | "review_only";
    placedLevel?: number;
  } = {},
): Promise<{ ok: boolean; marked: number }> {
  const response = await page.request.post("/api/onboarding/complete", {
    data: {
      persona: options.persona ?? "fresh",
      pace: options.pace ?? "normal",
      ...(options.placedLevel === undefined
        ? {}
        : { placedLevel: options.placedLevel }),
    },
  });
  if (!response.ok()) {
    throw new Error(
      `onboarding failed (${response.status()}): ${await response.text()}`,
    );
  }
  return (await response.json()) as { ok: boolean; marked: number };
}

export async function getSchedules(page: Page): Promise<Schedule[]> {
  const response = await page.request.get("/api/schedules");
  if (!response.ok()) {
    throw new Error(`schedules failed (${response.status()})`);
  }
  const body = (await response.json()) as { schedules: Schedule[] };
  return body.schedules;
}

export async function scheduleIdFor(
  page: Page,
  termType: Schedule["termType"],
  nameIncludes?: string,
): Promise<number> {
  const schedules = await getSchedules(page);
  const match = schedules.find(
    (schedule) =>
      schedule.termType === termType &&
      (nameIncludes === undefined || schedule.name.includes(nameIncludes)),
  );
  if (!match) throw new Error(`no ${termType} schedule found`);
  return match.id;
}

export async function startQuiz(
  page: Page,
  scheduleId: number,
): Promise<StartedQuiz> {
  const response = await page.request.post("/api/quiz/start", {
    data: { scheduleId },
  });
  if (!response.ok()) {
    throw new Error(
      `quiz start failed (${response.status()}): ${await response.text()}`,
    );
  }
  return (await response.json()) as StartedQuiz;
}

export async function finishQuiz(page: Page, sessionId: number) {
  await page.request.post("/api/quiz/finish", { data: { sessionId } });
}

export async function finishActiveQuiz(page: Page, scheduleId: number) {
  const response = await page.request.get(
    `/api/quiz/active?scheduleId=${scheduleId}`,
  );
  if (!response.ok()) return;
  const body = (await response.json()) as
    | { active: false }
    | { active: true; sessionId: number };
  if (body.active) await finishQuiz(page, body.sessionId);
}

export async function setDueMastery(
  userId: number,
  termType: "word" | "hanzi" | "sentence",
  termId: number,
  vector: string,
  level = 0,
) {
  await db().query(
    `insert into mastery_states
       (user_id, term_type, term_id, vector, level, due_at, last_studied_at, introduced_at)
     values ($1, $2, $3, $4, $5, now() - interval '1 minute', null, null)
     on conflict (user_id, term_type, term_id, vector)
     do update set level = excluded.level, due_at = excluded.due_at`,
    [userId, termType, termId, vector, level],
  );
}

export async function wordId(simplified: string): Promise<number> {
  const { rows } = await db().query(
    "select id from words where simplified = $1 limit 1",
    [simplified],
  );
  const id = rows[0]?.id as number | undefined;
  if (!id) throw new Error(`word not found: ${simplified}`);
  return id;
}

export async function hanziId(char: string): Promise<number> {
  const { rows } = await db().query(
    "select id from hanzi where char = $1 limit 1",
    [char],
  );
  const id = rows[0]?.id as number | undefined;
  if (!id) throw new Error(`hanzi not found: ${char}`);
  return id;
}

export async function sentenceSid(id: string): Promise<number> {
  const { rows } = await db().query(
    "select sid from sentences where id = $1 limit 1",
    [id],
  );
  const sid = rows[0]?.sid as number | undefined;
  if (sid === undefined) throw new Error(`sentence not found: ${id}`);
  return sid;
}

/** Newest active session snapshot for a user (correctOptionId lives only here). */
export async function activeQueue(userId: number): Promise<SnapshotQuestion[]> {
  const { rows } = await db().query(
    `select queue from quiz_sessions
      where user_id = $1 and status = 'active'
      order by created_at desc, id desc
      limit 1`,
    [userId],
  );
  const queue = rows[0]?.queue;
  return Array.isArray(queue) ? (queue as SnapshotQuestion[]) : [];
}

function normalized(texts: string[]): string[] {
  return texts.map((text) => text.trim());
}

export function findSnapshotQuestion(
  queue: SnapshotQuestion[],
  prompt: string,
  optionTexts: string[],
): SnapshotQuestion | undefined {
  const wanted = normalized(optionTexts).join("|");
  return queue.find(
    (question) =>
      question.prompt === prompt &&
      Array.isArray(question.options) &&
      normalized(question.options.map((option) => option.text)).join("|") ===
        wanted,
  );
}

export function feedbackSection(page: Page) {
  return page.locator('section[aria-label="Answer feedback"]');
}

export async function studyThroughCards(page: Page) {
  const lesson = page.getByRole("button", { name: /Got it/ });
  const question = page.locator('section[aria-labelledby="question-prompt"]');

  for (let step = 0; step < 100; step += 1) {
    await expect
      .poll(
        async () =>
          (await lesson.isVisible().catch(() => false)) ||
          (await question.isVisible().catch(() => false)),
        { timeout: 25_000 },
      )
      .toBe(true);

    if (await question.isVisible().catch(() => false)) return;

    await lesson.click();
  }

  await expect(question).toBeVisible();
}

export const passLessonIfPresent = studyThroughCards;

export async function openStudy(page: Page, scheduleId: number) {
  await page.goto(`/study/${scheduleId}`);
  await studyThroughCards(page);
}

export async function currentPrompt(page: Page): Promise<string> {
  return (await page.locator("#question-prompt").innerText()).trim();
}

export async function revealChoices(page: Page) {
  const show = page.getByRole("button", { name: /Show choices/ });
  if (await show.isVisible().catch(() => false)) {
    await show.click();
  }
  await expect(page.locator("fieldset button").first()).toBeVisible();
}

export async function optionTexts(page: Page): Promise<string[]> {
  return page.locator("fieldset button").evaluateAll((buttons) =>
    buttons.map((button) => {
      const spans = button.querySelectorAll(":scope > span");
      return (spans[1]?.textContent ?? button.textContent ?? "").trim();
    }),
  );
}

export async function answerViaDb(
  page: Page,
  userId: number,
  wantCorrect: boolean,
): Promise<{ prompt: string; optionTexts: string[] }> {
  const prompt = await currentPrompt(page);
  await revealChoices(page);
  const texts = await optionTexts(page);
  const queue = await activeQueue(userId);
  const question = findSnapshotQuestion(queue, prompt, texts);

  if (!question?.options?.length || !question.correctOptionId) {
    throw new Error(`could not resolve question snapshot for "${prompt}"`);
  }

  const correctIndex = question.options.findIndex(
    (option) => option.id === question.correctOptionId,
  );
  const index = wantCorrect
    ? correctIndex
    : question.options.findIndex((option) => option.id !== question.correctOptionId);

  if (index < 0) throw new Error(`no ${wantCorrect ? "correct" : "wrong"} option`);

  await page.locator("fieldset button").nth(index).click();
  await expect(feedbackSection(page)).toBeVisible();
  return { prompt, optionTexts: texts };
}

export async function progressCounts(page: Page) {
  const text = await page
    .getByText(/\d+ \/ \d+ · \d+ to re-ask/)
    .innerText();
  const match = text.match(/(\d+)\s*\/\s*(\d+)\s*·\s*(\d+)/);
  if (!match) throw new Error(`could not parse progress: ${text}`);
  return {
    completed: Number(match[1]),
    total: Number(match[2]),
    reask: Number(match[3]),
  };
}

export async function clickNext(page: Page) {
  await page.getByRole("button", { name: /On to the next one/ }).click();
}

export async function waitForNextState(page: Page) {
  const summary = page.getByRole("heading", {
    name: /Session complete|All caught up/,
  });
  const lesson = page.getByRole("button", { name: /Got it/ });
  const question = page.locator('section[aria-labelledby="question-prompt"]');

  await expect
    .poll(
      async () =>
        (await summary.isVisible().catch(() => false)) ||
        (await lesson.isVisible().catch(() => false)) ||
        (await question.isVisible().catch(() => false)),
      { timeout: 25_000 },
    )
    .toBe(true);

  if (await summary.isVisible().catch(() => false)) return;
  await passLessonIfPresent(page);
}

export async function search(
  page: Page,
  query: string,
  type: "word" | "hanzi" = "word",
) {
  await page.goto("/search");
  if (type === "hanzi") {
    await page.getByRole("button", { name: "Characters", exact: true }).click();
  }
  await page.locator("#term-search").fill(query);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/\d+ match/)).toBeVisible({ timeout: 25_000 });
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function openSearchResult(page: Page, text: string) {
  await page
    .getByRole("button", { name: new RegExp(escapeRegExp(text)) })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Word details|Character details/)).toBeVisible();
  return dialog;
}
