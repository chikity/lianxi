import { expect, test } from "@playwright/test";

import { loginFresh } from "./helpers";

test("[W1] worksheets: add 一 via search and render its stroke sequence", async ({
  page,
}) => {
  await loginFresh(page, "w1");
  await page.goto("/worksheets");

  await expect(
    page.getByRole("heading", { name: "Make a practice sheet." }),
  ).toBeVisible({ timeout: 25_000 });

  await page.locator("#worksheet-search").fill("一");
  await page.getByRole("button", { name: "Search", exact: true }).click();

  const addYi = page.getByRole("button", {
    name: "Add 一 to worksheet",
  });
  await expect(addYi).toBeVisible({ timeout: 25_000 });
  await addYi.click();

  await expect(page.getByTestId("worksheet-char-一")).toBeVisible({
    timeout: 25_000,
  });

  const strokePaths = page
    .getByTestId("stroke-sequence")
    .first()
    .locator("svg path");
  await expect(strokePaths.first()).toBeVisible();
  expect(await strokePaths.count()).toBeGreaterThan(0);
});
