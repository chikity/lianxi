import { expect, test } from "@playwright/test";

import {
  completeOnboarding,
  loginFresh,
  setDueMastery,
  wordId,
} from "./helpers";

test("[analyzer] segments render and 中国 carries a known stamp", async ({
  page,
}) => {
  const { userId } = await loginFresh(page, "analyzer-known");
  await completeOnboarding(page);

  const china = await wordId("中国");
  await setDueMastery(userId, "word", china, "hanzi→pinyin", 1);

  await page.goto("/analyzer");
  await page.getByLabel("Chinese text").fill("中国龘");
  await page.getByRole("button", { name: "Analyze" }).click();

  await expect(
    page.getByRole("region", { name: "Analyzer summary" }),
  ).toBeVisible();

  const knownSegment = page.locator('[data-segment="中国"]');
  await expect(knownSegment).toHaveAttribute("data-known", "true");
  await expect(knownSegment.getByText("Lv 1")).toBeVisible();

  const unknownSegment = page.locator('[data-segment="龘"]');
  await expect(unknownSegment).toHaveAttribute("data-known", "false");
  await expect(unknownSegment).toHaveAttribute("data-kind", "unknown");
});

test("[analyzer] studying unknown words creates a dashboard pile", async ({
  page,
}) => {
  const { userId } = await loginFresh(page, "analyzer-pile");
  await completeOnboarding(page);

  const china = await wordId("中国");
  await setDueMastery(userId, "word", china, "hanzi→pinyin", 1);

  await page.goto("/analyzer");
  await page.getByLabel("Chinese text").fill("中国学生");
  await page.getByRole("button", { name: "Analyze" }).click();

  const studyButton = page.getByRole("button", {
    name: /Study the 1 unknown word/,
  });
  await expect(studyButton).toBeVisible();
  await studyButton.click();

  await expect(page.getByText(/Study pile created/)).toBeVisible();
  await page.getByRole("link", { name: "Open the dashboard" }).click();

  await expect(
    page.getByRole("heading", { name: "Your study piles" }),
  ).toBeVisible({ timeout: 25_000 });
  await expect(
    page.locator("article").filter({ hasText: "From your text ·" }).first(),
  ).toBeVisible();
});

test("[analyzer] rejects text over the 25,000 character limit", async ({
  page,
}) => {
  await loginFresh(page, "analyzer-limit");
  await page.goto("/analyzer");

  const tooLong = "中".repeat(25_001);
  await page.getByLabel("Chinese text").fill(tooLong);

  await expect(page.getByText("25,001 / 25,000 characters")).toBeVisible();
  await expect(page.getByRole("button", { name: "Analyze" })).toBeDisabled();

  const response = await page.request.post("/api/analyzer", {
    data: { text: tooLong },
  });
  expect(response.status()).toBe(400);
});
