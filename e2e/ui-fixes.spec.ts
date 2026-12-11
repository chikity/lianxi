import { expect, test } from "@playwright/test";

import {
  completeOnboarding,
  getSchedules,
  hanziId,
  loginFresh,
  openSearchResult,
  search,
  setDueMastery,
} from "./helpers";

test("[P1] 390px bottom tabs are visible, navigate, and do not scroll horizontally", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginFresh(page, "p1");
  await completeOnboarding(page);
  await page.goto("/dashboard");

  await expect(
    page.getByRole("heading", { name: "Ready when you are." }),
  ).toBeVisible({ timeout: 25_000 });

  const tabbar = page.getByRole("navigation", { name: "Mobile primary" });
  await expect(tabbar).toBeVisible();

  const tabs = tabbar.getByRole("link");
  await expect(tabs).toHaveCount(5);
  for (const name of ["Home", "Search", "Grammar", "Analyzer", "Stats"]) {
    await expect(tabbar.getByRole("link", { name })).toBeVisible();
  }

  await expect(
    page.getByRole("button", { name: "More navigation" }),
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open Studypad" })).toBeVisible();

  // One settings control replaces the two standalone header chips.
  await expect(
    page.getByRole("button", { name: "Display settings" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /characters selected/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Light theme" }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Display settings" }).click();
  const settings = page.getByRole("dialog", { name: "Display settings" });
  await expect(settings).toBeVisible();
  await expect(
    settings.getByRole("button", { name: /characters selected/ }),
  ).toBeVisible();
  await expect(
    settings.getByRole("button", { name: "Light theme" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();

  const metrics = await page.evaluate(() => ({
    scrollWidth: document.body.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);

  await tabbar.getByRole("link", { name: "Grammar" }).click();
  await expect(page).toHaveURL(/\/grammar$/);
  await expect(
    page
      .getByRole("navigation", { name: "Mobile primary" })
      .getByRole("link", { name: "Grammar" }),
  ).toHaveAttribute("aria-current", "page");
});

test("[P2] study page mount scrolls to top", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { userId } = await loginFresh(page, "p2");
  await completeOnboarding(page);

  const schedule = (await getSchedules(page)).find(
    (item) => item.termType === "word",
  );
  if (!schedule) throw new Error("no word schedule found");
  expect(userId).toBeGreaterThan(0);

  await page.goto("/dashboard");
  const studyLink = page.getByRole("link", {
    name: `Study ${schedule.name}`,
  });
  await expect(studyLink).toBeVisible({ timeout: 25_000 });

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0);

  await studyLink.click();
  await expect(page.getByText(/A LITTLE PRACTICE|A NEW PAGE/)).toBeVisible({
    timeout: 25_000,
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test("[P3] a known-char pinyin cell reveals on tap", async ({ page }) => {
  const { userId } = await loginFresh(page, "p3");
  const ge = await hanziId("哥");
  await setDueMastery(userId, "hanzi", ge, "meaning", 1);

  await search(page, "哥哥");
  const dialog = await openSearchResult(page, "哥哥");

  const figure = dialog.locator("figure", { hasText: "哥哥" }).first();
  await expect(figure).toBeVisible();

  const reveal = figure
    .getByRole("button", { name: /show pinyin/i })
    .first();
  await expect(reveal).toBeVisible();

  const cell = reveal.locator("xpath=..");
  await expect(cell.locator('[data-testid="cell-pinyin"]')).toHaveCount(0);

  await reveal.click();
  await expect(cell.locator('[data-testid="cell-pinyin"]')).toBeVisible();
});
