import { expect, test } from "@playwright/test";

import {
  completeOnboarding,
  finishQuiz,
  loginFresh,
  scheduleIdFor,
  startQuiz,
} from "./helpers";

test("[stats] a fresh user sees zeroed window stats", async ({ page }) => {
  await loginFresh(page, "stats-zero");
  await page.goto("/stats");

  await expect(
    page.getByRole("heading", { name: "Your practice, in numbers." }),
  ).toBeVisible({ timeout: 25_000 });

  await expect(
    page.locator(
      '[data-category="words"] [data-window="today"] [data-stat="questions"]',
    ),
  ).toHaveText("0");
  await expect(
    page.locator(
      '[data-category="words"] [data-window="today"] [data-stat="accuracyPercent"]',
    ),
  ).toHaveText("0%");
  await expect(
    page.locator(
      '[data-category="words"] [data-window="allTime"] [data-stat="questions"]',
    ),
  ).toHaveText("0");

  await page.getByRole("tab", { name: "Characters" }).click();
  await expect(
    page.locator(
      '[data-category="hanzi"] [data-window="today"] [data-stat="questions"]',
    ),
  ).toHaveText("0");
});

test("[stats] one answered word question lands in today's words window", async ({
  page,
}) => {
  await loginFresh(page, "stats-answer");
  await completeOnboarding(page);

  const wordsId = await scheduleIdFor(page, "word");
  const started = await startQuiz(page, wordsId);
  expect(started.questions.length).toBeGreaterThan(0);

  const question = started.questions[0]!;
  const answer =
    question.options && question.options.length > 0
      ? question.options[0]!.id
      : "ma";

  const response = await page.request.post("/api/quiz/answer", {
    data: {
      sessionId: started.sessionId,
      qid: question.qid,
      answer,
    },
  });
  expect(response.ok()).toBeTruthy();
  await finishQuiz(page, started.sessionId);

  const stats = await page.request.get("/api/stats");
  expect(stats.ok()).toBeTruthy();
  const body = (await stats.json()) as {
    windowStats: {
      words: {
        today: { questions: number; termsStudied: number };
      };
    };
  };
  expect(body.windowStats.words.today.questions).toBe(1);
  expect(body.windowStats.words.today.termsStudied).toBe(1);

  await page.goto("/stats");
  await expect(
    page.locator(
      '[data-category="words"] [data-window="today"] [data-stat="questions"]',
    ),
  ).toHaveText("1");
  await expect(
    page.locator(
      '[data-category="words"] [data-window="today"] [data-stat="termsStudied"]',
    ),
  ).toHaveText("1");
});
