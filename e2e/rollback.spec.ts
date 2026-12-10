import { expect, test } from "@playwright/test";

import {
  completeOnboarding,
  db,
  loginFresh,
  wordId,
} from "./helpers";

const DAY_MS = 24 * 60 * 60 * 1000;

test("[R1] rewind shifts missed due dates forward and leaves future rows", async ({
  page,
}) => {
  const { userId } = await loginFresh(page, "r1");
  await completeOnboarding(page);

  const terms = {
    yesterday: await wordId("一"),
    twoDaysAgo: await wordId("七"),
    twoAndHalfDaysAgo: await wordId("三"),
    future: await wordId("五"),
  };
  const vector = "tones";

  await db().query(
    `insert into mastery_states
       (user_id, term_type, term_id, vector, level, due_at, last_studied_at, introduced_at)
     values
       ($1, 'word', $2, $6, 2, now() - interval '1 day', null, now() - interval '10 days'),
       ($1, 'word', $3, $6, 2, now() - interval '2 days', null, now() - interval '10 days'),
       ($1, 'word', $4, $6, 2, now() - interval '2 days 12 hours', null, now() - interval '10 days'),
       ($1, 'word', $5, $6, 2, now() + interval '5 days', null, now() - interval '10 days')
     on conflict (user_id, term_type, term_id, vector)
     do update set due_at = excluded.due_at, level = excluded.level`,
    [
      userId,
      terms.yesterday,
      terms.twoDaysAgo,
      terms.twoAndHalfDaysAgo,
      terms.future,
      vector,
    ],
  );

  const before = await dueMs(userId, Object.values(terms), vector);

  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Ready when you are." }),
  ).toBeVisible({ timeout: 25_000 });

  await page
    .getByRole("button", { name: "Rewind up to 10 days" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Rewind your account" });
  await expect(dialog).toBeVisible();

  await dialog.getByRole("button", { name: "Increase days back" }).click();
  await dialog.getByRole("button", { name: "Increase days back" }).click();
  await expect(dialog.getByText("3 days")).toBeVisible();

  await dialog.getByRole("button", { name: "Rewind reviews" }).click();
  await expect(page.getByRole("status")).toContainText("Rewound 3 reviews");

  const after = await dueMs(userId, Object.values(terms), vector);

  for (const termId of [
    terms.yesterday,
    terms.twoDaysAgo,
    terms.twoAndHalfDaysAgo,
  ]) {
    const shifted = Number(after.get(termId)) - Number(before.get(termId));
    expect(shifted).toBe(3 * DAY_MS);
  }

  expect(Number(after.get(terms.future))).toBe(
    Number(before.get(terms.future)),
  );
});

async function dueMs(
  userId: number,
  termIds: number[],
  vector: string,
): Promise<Map<number, string>> {
  const { rows } = await db().query(
    `select term_id, (extract(epoch from due_at) * 1000)::bigint as ms
     from mastery_states
     where user_id = $1
       and term_type = 'word'
       and vector = $2
       and term_id = any($3::int[])`,
    [userId, vector, termIds],
  );
  return new Map(
    rows.map((row) => [Number(row.term_id), String(row.ms)]),
  );
}
