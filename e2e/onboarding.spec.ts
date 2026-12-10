import { expect, test, type Page } from "@playwright/test";

import {
  finishQuiz,
  loginFresh,
  scheduleIdFor,
  startQuiz,
} from "./helpers";

async function openProbe(page: Page) {
  await page.goto("/welcome");
  await page.getByRole("button", { name: /I already know some/ }).click();
  await page.getByRole("button", { name: /^Next/ }).click();
  await expect(
    page.getByRole("heading", { name: /Which of these feel like old friends/ }),
  ).toBeVisible({ timeout: 25_000 });
  await expect(
    page.locator('section[aria-label="HSK 1 samples"]'),
  ).toBeVisible({ timeout: 25_000 });
}

async function markFirstThree(page: Page, level: number) {
  const group = page.locator(`section[aria-label="HSK ${level} samples"]`);
  await expect(group).toBeVisible();
  for (let index = 0; index < 3; index += 1) {
    await group.locator('button[aria-label^="Mark "]').first().click();
  }
}

async function finishWizard(page: Page, paceName: RegExp) {
  await page.getByRole("button", { name: paceName }).click();
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes("/api/onboarding/complete") && response.ok(),
    ),
    page.getByRole("button", { name: /Finish setup/ }).click(),
  ]);
}

test("[A1] probe renders 5 words for each HSK level", async ({ page }) => {
  await loginFresh(page, "a1");
  await openProbe(page);

  for (const level of [1, 2, 3]) {
    const group = page.locator(`section[aria-label="HSK ${level} samples"]`);
    await expect(group).toBeVisible();
    await expect(group.locator('button[aria-label^="Mark "]')).toHaveCount(5);
  }
});

test("[A2] three familiar HSK 1 + three HSK 2 hints HSK 2", async ({ page }) => {
  await loginFresh(page, "a2");
  await openProbe(page);

  await markFirstThree(page, 1);
  await markFirstThree(page, 2);

  await expect(page.getByText(/Looking like HSK 2/)).toBeVisible();
});

test("[A3] finishing at HSK 2 confirms placement and serves non-HSK1 words", async ({
  page,
}) => {
  const { userId } = await loginFresh(page, "a3");
  await openProbe(page);

  const hsk1Group = page.locator('section[aria-label="HSK 1 samples"]');
  const markedSamples = await hsk1Group
    .locator('button[aria-label^="Mark "]')
    .evaluateAll((buttons) =>
      buttons.slice(0, 3).map((button) =>
        (button.getAttribute("aria-label") ?? "")
          .replace(/^Mark /, "")
          .replace(/ as familiar$/, ""),
      ),
    );

  await markFirstThree(page, 1);
  await markFirstThree(page, 2);
  await expect(page.getByText(/Looking like HSK 2/)).toBeVisible();

  await page.getByRole("button", { name: /^Continue/ }).click();
  await finishWizard(page, /Relaxed/);
  await expect(page.getByText(/HSK 2 it is/)).toBeVisible();

  const wordsId = await scheduleIdFor(page, "word");
  const started = await startQuiz(page, wordsId);
  expect(started.questions.length).toBeGreaterThan(0);
  for (const question of started.questions) {
    expect(markedSamples).not.toContain(question.prompt);
  }
  await finishQuiz(page, started.sessionId);
  expect(userId).toBeGreaterThan(0);
});

test("[A4] Relaxed pace serves exactly 3 new words in the first round", async ({
  page,
}) => {
  await loginFresh(page, "a4");
  await page.goto("/welcome");
  await page.getByRole("button", { name: /Fresh start/ }).click();
  await page.getByRole("button", { name: /^Next/ }).click();
  await expect(
    page.getByRole("heading", { name: /How full should each round feel/ }),
  ).toBeVisible();

  await finishWizard(page, /Relaxed/);
  await expect(page.getByText(/Starting from the very first page/)).toBeVisible();

  const wordsId = await scheduleIdFor(page, "word");
  const started = await startQuiz(page, wordsId);
  expect(started.questions).toHaveLength(3);
  await finishQuiz(page, started.sessionId);
});

test("[A5] Fresh start skips the probe", async ({ page }) => {
  await loginFresh(page, "a5");
  await page.goto("/welcome");
  await page.getByRole("button", { name: /Fresh start/ }).click();
  await page.getByRole("button", { name: /^Next/ }).click();

  await expect(
    page.getByRole("heading", { name: /How full should each round feel/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Which of these feel like old friends/ }),
  ).toHaveCount(0);
  await expect(
    page.locator('section[aria-label="HSK 1 samples"]'),
  ).toHaveCount(0);
});
