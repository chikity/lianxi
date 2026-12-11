import { expect, test, type Page } from "@playwright/test";

import {
  activeQueue,
  answerViaDb,
  clickNext,
  completeOnboarding,
  currentPrompt,
  feedbackSection,
  findSnapshotQuestion,
  finishActiveQuiz,
  loginFresh,
  openSearchResult,
  openStudy,
  optionTexts,
  passLessonIfPresent,
  progressCounts,
  revealChoices,
  scheduleIdFor,
  search,
  setDueMastery,
  waitForNextState,
  wordId,
} from "./helpers";

async function feedbackIsCorrect(page: Page): Promise<boolean> {
  return (await feedbackSection(page).innerText()).includes("Nice one");
}

test("[B1] a wrong answer still advances progress and requeues", async ({
  page,
}) => {
  const { userId } = await loginFresh(page, "b1");
  await completeOnboarding(page);
  const wordsId = await scheduleIdFor(page, "word");
  await openStudy(page, wordsId);

  const before = await progressCounts(page);
  await answerViaDb(page, userId, false);
  expect(await feedbackIsCorrect(page)).toBe(false);

  const after = await progressCounts(page);
  expect(after.completed).toBeGreaterThan(before.completed);
  expect(after.reask).toBeGreaterThanOrEqual(1);

  await finishActiveQuiz(page, wordsId);
});

test("[B2] three misses on the same card set it aside and finish the round", async ({
  page,
}) => {
  const { userId } = await loginFresh(page, "b2");
  await completeOnboarding(page);
  const wordsId = await scheduleIdFor(page, "word");
  await openStudy(page, wordsId);

  let targetPrompt = "";
  let targetOptions: string[] = [];
  let wrongs = 0;
  let setAsideSeen = false;

  const summary = page.getByRole("heading", {
    name: /Session complete|All caught up/,
  });

  for (let step = 0; step < 40; step += 1) {
    if (await summary.isVisible().catch(() => false)) break;

    const question = page.locator(
      'section[aria-labelledby="question-prompt"]',
    );
    if (!(await question.isVisible().catch(() => false))) {
      await page.waitForTimeout(300);
      continue;
    }

    const prompt = await currentPrompt(page);
    await revealChoices(page);
    const texts = await optionTexts(page);
    const snapshot = findSnapshotQuestion(
      await activeQueue(userId),
      prompt,
      texts,
    );

    if (!snapshot?.options?.length || !snapshot.correctOptionId) {
      throw new Error(`no snapshot for prompt "${prompt}"`);
    }

    if (targetPrompt === "") {
      targetPrompt = prompt;
      targetOptions = texts;
    }

    const isTarget =
      prompt === targetPrompt && texts.join("|") === targetOptions.join("|");

    const wrongIndex = snapshot.options.findIndex(
      (option) => option.id !== snapshot.correctOptionId,
    );
    const correctIndex = snapshot.options.findIndex(
      (option) => option.id === snapshot.correctOptionId,
    );

    const index = isTarget && wrongs < 3 ? wrongIndex : correctIndex;
    expect(index).toBeGreaterThanOrEqual(0);

    await page.locator("fieldset button").nth(index).click();
    await expect(feedbackSection(page)).toBeVisible();

    if (isTarget && wrongs < 3) {
      wrongs += 1;
      if (wrongs === 3) {
        await expect(page.getByText(/set this one aside/i)).toBeVisible();
        setAsideSeen = true;
      }
    }

    await clickNext(page);
    await waitForNextState(page);
  }

  expect(setAsideSeen).toBe(true);
  await expect(summary).toBeVisible({ timeout: 25_000 });
});

test("[B3] reload resumes the counter instead of resetting to zero", async ({
  page,
}) => {
  // This case deliberately drives 6 cards + answers across a reload; allow
  // headroom on slower dev-server compiles.
  test.setTimeout(120_000);
  const { userId } = await loginFresh(page, "b3");
  await completeOnboarding(page);
  const wordsId = await scheduleIdFor(page, "word");
  await page.request.patch(`/api/schedules/${wordsId}/settings`, {
    data: { quizSize: 6, newPerQuiz: 6 },
  });
  await openStudy(page, wordsId);

  await answerViaDb(page, userId, true);
  await clickNext(page);
  await waitForNextState(page);
  await answerViaDb(page, userId, true);
  await clickNext(page);
  await waitForNextState(page);

  const beforeReload = await progressCounts(page);
  expect(beforeReload.completed).toBeGreaterThanOrEqual(2);
  expect(beforeReload.total).toBeGreaterThan(2);

  await page.reload();
  await passLessonIfPresent(page);

  const afterReload = await progressCounts(page);
  expect(afterReload.total).toBe(beforeReload.total);
  expect(afterReload.completed).toBeGreaterThanOrEqual(
    beforeReload.completed,
  );

  const summary = page.getByRole("heading", {
    name: /Session complete|All caught up/,
  });
  for (let step = 0; step < 40; step += 1) {
    if (await summary.isVisible().catch(() => false)) break;
    await answerViaDb(page, userId, true);
    await clickNext(page);
    await waitForNextState(page);
  }

  await expect(summary).toBeVisible({ timeout: 25_000 });
  await expect(
    page.getByText("Total answered").locator("..").locator("dd"),
  ).toHaveText(String(afterReload.total));
});

test("[B4] 中国 feedback exposes the spike audio sample", async ({ page }) => {
  const { userId } = await loginFresh(page, "b4");
  await completeOnboarding(page);

  const china = await wordId("中国");
  await setDueMastery(userId, "word", china, "hanzi→pinyin", 1);

  const wordsId = await scheduleIdFor(page, "word");
  await openStudy(page, wordsId);
  await expect(page.locator("#question-prompt")).toHaveText("中国", {
    timeout: 20_000,
  });

  await revealChoices(page);
  await page.locator("fieldset button").first().click();
  await expect(feedbackSection(page)).toBeVisible();

  await expect(
    page.getByRole("button", { name: "Play sample audio" }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('audio[src^="/audio/spike/"]')).toHaveAttribute(
    "src",
    /\/audio\/spike\/.+\.(wav|mp3)$/,
  );

  await finishActiveQuiz(page, wordsId);
});

test("[B5] 哥哥's example tints the whole 'older brother' phrase", async ({
  page,
}) => {
  await loginFresh(page, "b5");
  await search(page, "哥哥");
  const dialog = await openSearchResult(page, "哥哥");

  // Post HSK 4-9 expansion, 哥哥 carries multiple example sentences that
  // mention "older brother" — assert on the FIRST matching figure.
  const figure = dialog
    .locator("figure", { hasText: "older brother" })
    .first();
  await expect(figure).toBeVisible();

  const tinted = await figure
    .locator('figcaption [style*="background-color"]')
    .evaluateAll((elements) =>
      elements.map((element) => ({
        text: (element.textContent ?? "").trim().toLowerCase(),
        background: getComputedStyle(element).backgroundColor,
      })),
    );

  const older = tinted.find((item) => item.text === "older");
  const brother = tinted.find((item) => item.text === "brother");
  expect(older).toBeTruthy();
  expect(brother).toBeTruthy();
  expect(older?.background).not.toBe("rgba(0, 0, 0, 0)");
  expect(brother?.background).toBe(older?.background);
});

test("[B6] 书在床上 keeps partial washes (no reuse, no 'the' matches)", async ({
  page,
}) => {
  test.info().annotations.push({
    type: "note",
    description:
      "The current app intentionally tints the single 上 token; the no-reuse invariant (one 在 only, no 'the' wash) is what this case asserts.",
  });

  await loginFresh(page, "b6");
  await search(page, "床");
  const dialog = await openSearchResult(page, "床");

  const figure = dialog.locator("figure", { hasText: "书在床上" });
  await expect(figure).toBeVisible();

  const tintedChars = await figure
    .locator('div[aria-hidden="true"]')
    .first()
    .locator('span[style*="background-color"]')
    .evaluateAll((elements) =>
      elements.map((element) => (element.textContent ?? "").trim()),
    );

  expect(tintedChars).toEqual(expect.arrayContaining(["书", "床", "不"]));
  // The repeated 在 must not reuse the first 在's English "on".
  expect(tintedChars.filter((char) => char === "在")).toHaveLength(1);

  const tintedEnglish = await figure
    .locator('figcaption [style*="background-color"]')
    .evaluateAll((elements) =>
      elements.map((element) =>
        (element.textContent ?? "").trim().toLowerCase(),
      ),
    );
  expect(tintedEnglish).not.toContain("the");
});
