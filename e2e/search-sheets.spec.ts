import { expect, test } from "@playwright/test";

import { loginFresh, openSearchResult, search } from "./helpers";

test("[D1] search zhongguo finds 中国", async ({ page }) => {
  await loginFresh(page, "d1");
  await search(page, "zhongguo");
  await expect(page.getByText("中国", { exact: true }).first()).toBeVisible();
});

test("[D2] search thank finds 谢谢", async ({ page }) => {
  await loginFresh(page, "d2");
  await search(page, "thank");
  await expect(page.getByText("谢谢", { exact: true }).first()).toBeVisible();
});

test("[D3] hanzi tab search 5 returns 5-stroke characters", async ({ page }) => {
  await loginFresh(page, "d3");
  await search(page, "5", "hanzi");
  await expect(page.getByText("5 strokes").first()).toBeVisible();
});

test("[D4] term sheet shows mastery chips and Well stamps level 6", async ({
  page,
}) => {
  await loginFresh(page, "d4");
  await search(page, "zhongguo");
  const dialog = await openSearchResult(page, "中国");

  await expect(dialog.getByText("Your review marks")).toBeVisible();
  await dialog.getByRole("button", { name: /^Well/ }).click();

  const mastery = dialog.locator('section[aria-labelledby="mastery-title"]');
  await expect(mastery.getByText("Lv 6").first()).toBeVisible({
    timeout: 20_000,
  });
});

test("[D5] 简/繁 toggle makes traditional the primary result form", async ({
  page,
}) => {
  await loginFresh(page, "d5");
  await page.goto("/search");

  await page.getByRole("button", { name: "Display settings" }).click();
  const toggle = page.getByRole("button", {
    name: /Simplified characters selected/,
  });
  await expect(toggle).toBeVisible();

  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes("/api/settings") && response.ok(),
    ),
    toggle.click(),
  ]);
  await expect(
    page.getByRole("button", { name: /Traditional characters selected/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Display settings" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();

  await page.locator("#term-search").fill("上学");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/\d+ match/)).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText("上學", { exact: true }).first()).toBeVisible();
});
