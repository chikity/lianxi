import { expect, test } from "@playwright/test";

import { completeOnboarding, loginFresh } from "./helpers";

test("[grammar] index lists points and filters them client-side", async ({
  page,
}) => {
  await loginFresh(page, "grammar-index");
  await completeOnboarding(page);

  await page.goto("/grammar");

  await expect(
    page.getByRole("heading", { name: "The patterns behind the sentences." }),
  ).toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole("heading", { name: "HSK 3" })).toBeVisible();

  const possessiveBa = page.getByRole("link", { name: /把字句/ });
  await expect(possessiveBa).toBeVisible();
  await expect(page.getByText(/104 sentences/)).toBeVisible();

  await page.getByRole("searchbox", { name: "Search grammar points" }).fill("把字");
  await expect(possessiveBa).toBeVisible();
  await expect(page.getByRole("link", { name: /被字句/ })).toHaveCount(0);

  await page.getByRole("searchbox", { name: "Search grammar points" }).fill("");
  await expect(page.getByRole("link", { name: /被字句/ })).toBeVisible();
});

test("[grammar] a point page shows its drafted explanation and washed examples", async ({
  page,
}) => {
  await loginFresh(page, "grammar-point");
  await completeOnboarding(page);

  await page.goto("/grammar");
  await page.getByRole("link", { name: /把字句/ }).click();

  await expect(
    page.getByRole("heading", { name: "How it works" }),
  ).toBeVisible({ timeout: 25_000 });
  await expect(
    page.getByText(
      "The 把 construction moves a definite object in front of the verb",
    ),
  ).toBeVisible();
  await expect(
    page.getByText("drafted explanation — community review welcome"),
  ).toBeVisible();

  const example = page
    .getByRole("figure", { name: "example sentence with translation" })
    .first();
  await expect(example).toBeVisible();
  await expect(example.getByText("我把被子放在床上了。")).toBeVisible();

  const washed = example.locator('span[style*="--wash"]');
  expect(await washed.count()).toBeGreaterThan(0);
});
