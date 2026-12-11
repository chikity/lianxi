import { expect, test } from "@playwright/test";

import {
  completeOnboarding,
  db,
  getSchedules,
  loginFresh,
  openSearchResult,
  search,
  startQuiz,
} from "./helpers";

async function clearCustomWord(simplified: string, pinyinNum: string) {
  await db().query(
    "delete from words where owner_user_id is not null and simplified = $1 and pinyin_num = $2",
    [simplified, pinyinNum],
  );
}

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
    page.getByRole("heading", { name: "Studypad", exact: true }),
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
    page.getByRole("heading", { name: "Studypad", exact: true }),
  ).toBeVisible({ timeout: 25_000 });

  await page.getByRole("button", { name: /Make these a study pile/ }).click();
  await expect(page.getByText(/Study pile created/)).toBeVisible();
  await page.getByRole("link", { name: "Open the dashboard" }).click();

  await expect(
    page.getByRole("heading", { name: "Your study piles" }),
  ).toBeVisible({ timeout: 25_000 });
  await expect(
    page.locator("article").filter({ hasText: "From your pad ·" }).first(),
  ).toBeVisible();
});

test("[S1] search inside the pad adds a result without navigating", async ({
  page,
}) => {
  await loginFresh(page, "studypad-inline");
  await page.goto("/studypad");
  await expect(
    page.getByRole("heading", { name: "Studypad", exact: true }),
  ).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText("0 saved")).toBeVisible();

  const urlBefore = page.url();
  await page
    .getByRole("searchbox", { name: "Search words to add to your pad" })
    .fill("中国");
  await page.getByRole("button", { name: "Search", exact: true }).click();

  const addButton = page.getByRole("button", { name: "Add 中国 to pad" });
  await expect(addButton).toBeVisible();
  await addButton.click();

  await expect(
    page.getByRole("button", { name: "Remove 中国 from pad" }),
  ).toBeVisible();
  await expect(page.getByText("1 saved")).toBeVisible();
  expect(page.url()).toBe(urlBefore);
  await expect(
    page
      .locator('section[aria-label="Saved cards"]')
      .getByText("中国", { exact: true }),
  ).toBeVisible();
});

test("[S2] a custom word joins the pad and its pile quiz", async ({ page }) => {
  const { userId } = await loginFresh(page, "studypad-custom");
  await completeOnboarding(page);
  await clearCustomWord("猫咪", "mao1 mi1");

  await page.goto("/studypad");
  await expect(
    page.getByRole("heading", { name: "Studypad", exact: true }),
  ).toBeVisible({ timeout: 25_000 });

  await page.getByRole("button", { name: "Add it as your own word" }).click();
  await page.getByLabel("Hanzi").fill("猫咪");
  await page.getByLabel("Pinyin", { exact: true }).fill("māo mī");
  await page.getByLabel("Meaning").fill("kitty; small cat");
  await page.getByRole("button", { name: "Add to my pad" }).click();

  await expect(page.getByText(/Added .*猫咪.* to your pad/)).toBeVisible();
  const savedCard = page
    .locator('section[aria-label="Saved cards"]')
    .locator("article")
    .filter({ hasText: "猫咪" });
  await expect(savedCard).toBeVisible();
  await expect(savedCard.getByText("your word")).toBeVisible();

  const { rows } = await db().query<{ id: number }>(
    "select id from words where simplified = $1 and owner_user_id = $2",
    ["猫咪", userId],
  );
  const customId = rows[0]?.id;
  expect(customId).toBeGreaterThan(0);

  // MC questions need three distractors, so give the pile three library
  // companions before starting it.
  const searchBox = page.getByRole("searchbox", {
    name: "Search words to add to your pad",
  });
  for (const word of ["中国", "谢谢", "妈妈"]) {
    await searchBox.fill(word);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByRole("button", { name: `Add ${word} to pad` }).click();
    await expect(
      page.getByRole("button", { name: `Remove ${word} from pad` }),
    ).toBeVisible();
  }

  await page.getByRole("button", { name: /Make these a study pile/ }).click();
  await expect(page.getByText(/Study pile created/)).toBeVisible();

  const pile = (await getSchedules(page))
    .filter((schedule) => schedule.name.includes("From your pad"))
    .at(-1);
  expect(pile).toBeTruthy();
  const started = await startQuiz(page, pile!.id);
  expect(started.questions.some((question) => question.termId === customId)).toBe(
    true,
  );
});

test("[S3] another user's search never sees a custom word", async ({
  page,
  browser,
}) => {
  const { userId: ownerId } = await loginFresh(page, "studypad-private-a");
  await clearCustomWord("猫猫", "mao1 mao1");

  const created = await page.request.post("/api/studypad/custom", {
    data: {
      simplified: "猫猫",
      pinyin: "māo māo",
      meaning: "kitty-cat",
    },
  });
  expect(created.status()).toBe(201);
  const createdBody = (await created.json()) as { wordId: number };
  expect(createdBody.wordId).toBeGreaterThan(0);

  const ownerSearch = await page.request.get(
    `/api/search?type=word&q=${encodeURIComponent("猫猫")}`,
  );
  const ownerBody = (await ownerSearch.json()) as {
    results: { id: number; simplified: string; ownWord?: boolean }[];
  };
  const ownerHit = ownerBody.results.find(
    (result) => result.simplified === "猫猫",
  );
  expect(ownerHit?.id).toBe(createdBody.wordId);
  expect(ownerHit?.ownWord).toBe(true);

  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3100";
  const otherContext = await browser.newContext({ baseURL });
  const otherPage = await otherContext.newPage();
  await loginFresh(otherPage, "studypad-private-b");

  const otherSearch = await otherPage.request.get(
    `/api/search?type=word&q=${encodeURIComponent("猫猫")}`,
  );
  const otherBody = (await otherSearch.json()) as {
    results: { simplified: string }[];
  };
  expect(
    otherBody.results.some((result) => result.simplified === "猫猫"),
  ).toBe(false);

  await otherContext.close();
  expect(ownerId).toBeGreaterThan(0);
});
