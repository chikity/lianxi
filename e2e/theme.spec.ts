import { expect, test } from "@playwright/test";

import { completeOnboarding, loginFresh } from "./helpers";

test("[C8] dark mode applies before content and keeps print paper-white", async ({
  page,
}) => {
  await loginFresh(page, "theme-dark");
  await completeOnboarding(page);

  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Ready when you are." }),
  ).toBeVisible({ timeout: 25_000 });

  await page.getByRole("button", { name: "Display settings" }).click();
  await expect(
    page.getByRole("dialog", { name: "Display settings" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(
    page.getByRole("dialog", { name: "Display settings" }),
  ).toBeVisible();

  await expect(page.locator("html")).toHaveClass(/dark/);
  const background = await page.evaluate(
    () => getComputedStyle(document.body).backgroundColor,
  );
  expect(background).toBe("rgb(34, 26, 20)");

  const cookie = await page.evaluate(() => document.cookie);
  expect(cookie).toContain("lianxi_theme=dark");

  await page.goto("/stats");
  const heading = page.getByRole("heading", {
    name: "Your practice, in numbers.",
  });
  await expect(heading).toBeVisible({ timeout: 25_000 });

  const headingColor = await heading.evaluate(
    (element) => getComputedStyle(element).color,
  );
  expect(headingColor).toBe("rgb(240, 231, 216)");

  await page.emulateMedia({ media: "print" });
  const printBackground = await page.evaluate(
    () => getComputedStyle(document.body).backgroundColor,
  );
  expect(printBackground).toBe("rgb(255, 255, 255)");
  await page.emulateMedia({ media: "screen" });
});
