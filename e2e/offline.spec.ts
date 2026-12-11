import { expect, test, type Page } from "@playwright/test";

import {
  completeOnboarding,
  loginFresh,
  wordId,
} from "./helpers";

async function createTwoQuestionPile(page: Page): Promise<number> {
  const words = ["中国", "谢谢", "学生", "老师"];
  const ids: number[] = [];

  for (const simplified of words) {
    const termId = await wordId(simplified);
    ids.push(termId);
    const response = await page.request.post("/api/studypad", {
      data: { termId, termType: "word" },
    });
    expect(response.ok()).toBeTruthy();
  }

  const scheduleResponse = await page.request.post("/api/studypad/schedule");
  expect(scheduleResponse.ok()).toBeTruthy();
  const body = (await scheduleResponse.json()) as { scheduleId: number };

  // Mark two of the four words as already known. The pile then serves exactly
  // two new questions while still having a four-word distractor pool.
  await page.request.post("/api/mastery/bulk", {
    data: { termIds: ids.slice(0, 2), level: 6, termType: "word" },
  });

  return body.scheduleId;
}

async function waitForOfflineSnapshot(page: Page, scheduleId: number) {
  await expect
    .poll(
      async () =>
        page.evaluate(async (id) => {
          const databases = await indexedDB.databases();
          if (!databases.some((entry) => entry.name === "lianxi-offline")) {
            return 0;
          }
          const database = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open("lianxi-offline");
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          if (!database.objectStoreNames.contains("sessions")) {
            database.close();
            return 0;
          }
          const session = await new Promise<{ questions?: unknown[] } | undefined>(
            (resolve, reject) => {
              const request = database
                .transaction("sessions", "readonly")
                .objectStore("sessions")
                .get(`schedule:${id}`);
              request.onsuccess = () =>
                resolve(request.result as { questions?: unknown[] } | undefined);
              request.onerror = () => reject(request.error);
            },
          );
          database.close();
          return session?.questions?.length ?? 0;
        }, scheduleId),
      { timeout: 60_000 },
    )
    .toBeGreaterThan(0);
}

async function correctOptionIndex(page: Page, scheduleId: number) {
  return page.evaluate(async (id) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("lianxi-offline");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const session = await new Promise<
      | {
          questions: {
            done: boolean;
            correctOptionId?: string;
            options?: { id: string; text: string }[];
          }[];
        }
      | undefined
    >((resolve, reject) => {
      const request = database
        .transaction("sessions", "readonly")
        .objectStore("sessions")
        .get(`schedule:${id}`);
      request.onsuccess = () =>
        resolve(
          request.result as
            | {
                questions: {
                  done: boolean;
                  correctOptionId?: string;
                  options?: { id: string; text: string }[];
                }[];
              }
            | undefined,
        );
      request.onerror = () => reject(request.error);
    });

    const question = session?.questions.find((item) => !item.done);
    if (!question?.options || !question.correctOptionId) return 0;
    return question.options.findIndex(
      (option) => option.id === question.correctOptionId,
    );
  }, scheduleId);
}

async function studyOfflinePile(page: Page, pileId: number) {
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Your study piles" }),
  ).toBeVisible({ timeout: 25_000 });

  await waitForOfflineSnapshot(page, pileId);
  await page.waitForTimeout(1000);

  // Dev mode intentionally has no service worker, so a hard network cut would
  // also block the study-page navigation. Simulate the app-level offline state
  // by failing API calls; the study page's fetch fallback then takes over.
  await page.context().route("**/api/**", (route) => route.abort());
  await page
    .locator("article")
    .filter({ hasText: "From your pad" })
    .getByRole("link", { name: /Study From your pad/ })
    .click();

  await expect(page).toHaveURL(new RegExp(`/study/${pileId}$`));
  await expect(page.getByText(/Offline — answers will sync/)).toBeVisible({
    timeout: 25_000,
  });
}

async function passLesson(page: Page) {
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
}

test("[O1] offline round syncs answers when the connection returns", async ({
  page,
}) => {
  const { userId } = await loginFresh(page, "offline-o1");
  await completeOnboarding(page);
  const pileId = await createTwoQuestionPile(page);

  await studyOfflinePile(page, pileId);
  await page.context().setOffline(true);

  const firstIndex = await correctOptionIndex(page, pileId);
  await passLesson(page);
  const show = page.getByRole("button", { name: /Show choices/ });
  if (await show.isVisible().catch(() => false)) await show.click();
  await page.locator("fieldset button").nth(firstIndex).click();
  await expect(
    page.getByRole("region", { name: "Offline answer feedback" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /On to the next one/ }).click();

  await passLesson(page);
  const showAgain = page.getByRole("button", { name: /Show choices/ });
  if (await showAgain.isVisible().catch(() => false)) await showAgain.click();
  const secondIndex = await correctOptionIndex(page, pileId);
  await page.locator("fieldset button").nth(secondIndex).click();
  await expect(
    page.getByRole("region", { name: "Offline answer feedback" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /On to the next one/ }).click();

  await expect(
    page.getByRole("heading", { name: /Session complete|All caught up/ }),
  ).toBeVisible({ timeout: 25_000 });
  await expect(
    page.getByText("Total answered").locator("..").locator("dd"),
  ).toHaveText("2");

  await page.context().unroute("**/api/**");
  await page.context().setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));

  await page.waitForFunction(
    async () => {
      const response = await fetch("/api/quiz/sync-status");
      if (!response.ok) return false;
      const body = (await response.json()) as { pending?: number };
      return body.pending === 0;
    },
    undefined,
    { timeout: 30_000 },
  );

  const china = await wordId("中国");
  const term = await page.request.get(`/api/terms/word/${china}`);
  expect(term.ok()).toBeTruthy();
  const termBody = (await term.json()) as { mastery: unknown[] };
  expect(termBody.mastery.length).toBeGreaterThan(0);

  await expect
    .poll(
      async () => {
        const active = await page.request.get(
          `/api/quiz/active?scheduleId=${pileId}`,
        );
        return (await active.json()) as { active: boolean };
      },
      { timeout: 15_000 },
    )
    .toMatchObject({ active: false });
  expect(userId).toBeGreaterThan(0);
});

test("[O2] an offline refresh resumes the round from the local snapshot", async ({
  page,
}) => {
  await loginFresh(page, "offline-o2");
  await completeOnboarding(page);
  const pileId = await createTwoQuestionPile(page);

  await studyOfflinePile(page, pileId);
  await page.context().setOffline(true);

  const firstIndex = await correctOptionIndex(page, pileId);
  await passLesson(page);
  const show = page.getByRole("button", { name: /Show choices/ });
  if (await show.isVisible().catch(() => false)) await show.click();
  await page.locator("fieldset button").nth(firstIndex).click();
  await expect(
    page.getByRole("region", { name: "Offline answer feedback" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /On to the next one/ }).click();
  await passLesson(page);

  const before = await page
    .getByText(/\d+ \/ \d+ · \d+ to re-ask/)
    .innerText();

  // True offline reload needs the production service worker, which dev mode
  // intentionally disables. Simulate the same app-level condition: keep the
  // HTML downloadable but fail API calls and report navigator.onLine=false.
  await page.context().setOffline(false);
  await page.context().addInitScript(() => {
    Object.defineProperty(navigator, "onLine", { get: () => false });
  });
  await page.reload();

  await expect(page.getByText(/Offline — answers will sync/)).toBeVisible({
    timeout: 25_000,
  });
  await passLesson(page);
  const after = await page
    .getByText(/\d+ \/ \d+ · \d+ to re-ask/)
    .innerText();

  const beforeCompleted = Number(before.match(/(\d+)\s*\//)?.[1] ?? 0);
  const afterCompleted = Number(after.match(/(\d+)\s*\//)?.[1] ?? 0);
  expect(afterCompleted).toBeGreaterThanOrEqual(beforeCompleted);
  expect(after).toContain("/ 2");
});
