import { expect, test } from "@playwright/test";

import {
  completeOnboarding,
  loginFresh,
  openSearchResult,
  search,
} from "./helpers";

test("[studypad] saving from a term sheet appears on the pad page", async ({
  page,
}) => {
  await loginFresh(page, "studypad-save");
  await search(page, "中国");
  const dialog = await openSearchResult(page, "中国");

  const saveButton = dialog.getByRole("button", { name: /Save to pad/ });
  await expect(saveButton).toBeEnabled();
  await saveButton.click();
  await expect(
    dialog.getByRole("button", { name: /In pad/ }),
  ).toBeVisible();

  await page.goto("/studypad");
  await expect(
    page.getByRole("heading", { name: "The Studypad." }),
  ).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText("中国", { exact: true })).toBeVisible();
});

test("[studypad] making a pile from the pad shows it on the dashboard", async ({
  page,
}) => {
  await loginFresh(page, "studypad-pile");
  await completeOnboarding(page);

  await search(page, "中国");
  const dialog = await openSearchResult(page, "中国");
  const saveButton = dialog.getByRole("button", { name: /Save to pad/ });
  await expect(saveButton).toBeEnabled();
  await saveButton.click();
  await expect(dialog.getByRole("button", { name: /In pad/ })).toBeVisible();

  await page.goto("/studypad");
  await expect(
    page.getByRole("heading", { name: "The Studypad." }),
  ).toBeVisible({ timeout: 25_000 });

  await page.getByRole("button", { name: /Make these a study pile/ }).click();
  await expect(page.getByText(/is on your desk/)).toBeVisible();
  await page.getByRole("link", { name: "Open the dashboard" }).click();

  await expect(
    page.getByRole("heading", { name: "Ready when you are." }),
  ).toBeVisible({ timeout: 25_000 });
  await expect(
    page.locator("article").filter({ hasText: "From your pad ·" }).first(),
  ).toBeVisible();
});
