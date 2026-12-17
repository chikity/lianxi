import { expect, test } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { db, loginFresh, wordId } from "./helpers";

const TERM = "一点儿";
const MANIFEST_PATH = path.join(process.cwd(), "public", "audio", "manifest.json");

type Manifest = Record<string, unknown>;

function readManifest(): Manifest {
  return JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as Manifest;
}

function writeManifest(manifest: Manifest) {
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
}

let restoreState: {
  term: string;
  wordId: number;
  manifestEntry: unknown;
  audio: Buffer;
}[] = [];

async function restore() {
  for (const entry of restoreState) {
    const { term, wordId: id, manifestEntry, audio } = entry;

    const manifest = readManifest();
    if (manifestEntry === undefined) delete manifest[term];
    else manifest[term] = manifestEntry;
    writeManifest(manifest);

    writeFileSync(
      path.join(process.cwd(), "public", "audio", "l1", `${id}.mp3`),
      audio,
    );

    await db().query(
      `insert into audio_triage
         (word_id, attempt, verdict, reasons, comment, triaged_by, updated_at)
       values ($1, 1, null, '[]'::jsonb, null, null, now())
       on conflict (word_id) do update
         set attempt = 1, verdict = null, reasons = '[]'::jsonb,
             comment = null, triaged_by = null, updated_at = now()`,
      [id],
    );
  }
  restoreState = [];
}

test.afterAll(async () => {
  await restore();
});

test("[audio-triage] fail removes from manifest, regenerate excludes, pass restores", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { userId } = await loginFresh(page, "audio-triage");
  expect(userId).toBeGreaterThan(0);

  const id = await wordId(TERM);
  const originalManifest = readManifest()[TERM];
  expect(originalManifest).toBeTruthy();
  const audioPath = path.join(
    process.cwd(),
    "public",
    "audio",
    "l1",
    `${id}.mp3`,
  );
  restoreState.push({
    term: TERM,
    wordId: id,
    manifestEntry: originalManifest,
    audio: readFileSync(audioPath),
  });

  try {
    await page.goto("/audio-triage");
    await expect(
      page.getByRole("heading", { name: "Audio triage" }),
    ).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(505, {
      timeout: 30_000,
    });

    const row = page.locator(
      `[data-testid="triage-row"][data-word="${TERM}"]`,
    );
    await expect(row).toBeVisible();

    // --- fail: chips + optional comment ---
    await row.getByRole("button", { name: `Fail ${TERM}` }).click();
    await page.getByRole("button", { name: "noise artifact" }).click();
    await page
      .locator(`#triage-comment-${id}`)
      .fill("hiss at 0.3 s");
    await page.getByRole("button", { name: "Save fail" }).click();

    await expect(page.getByText(/marked failed/)).toBeVisible({
      timeout: 25_000,
    });
    expect(readManifest()[TERM]).toBeUndefined();

    const failedApi = await page.request.get("/api/audio-triage?level=1");
    const failedBody = (await failedApi.json()) as {
      rows: {
        wordId: number;
        verdict: string | null;
        reasons: string[];
        comment: string | null;
      }[];
    };
    const failedRow = failedBody.rows.find((item) => item.wordId === id);
    expect(failedRow?.verdict).toBe("fail");
    expect(failedRow?.reasons).toContain("noise artifact");
    expect(failedRow?.comment).toBe("hiss at 0.3 s");

    const failedSpike = await page.request.get("/api/audio-spike");
    const failedSpikeBody = (await failedSpike.json()) as {
      entries: Record<string, unknown>;
    };
    expect(failedSpikeBody.entries[TERM]).toBeUndefined();

    // --- regenerate: attempt 2, verdict null, still excluded ---
    await row.getByRole("button", { name: `Regenerate ${TERM}` }).click();
    await expect(page.getByText(/Regenerated 1 file/)).toBeVisible({
      timeout: 90_000,
    });

    expect(readManifest()[TERM]).toBeUndefined();
    const regeneratedApi = await page.request.get("/api/audio-triage?level=1");
    const regeneratedBody = (await regeneratedApi.json()) as {
      rows: { wordId: number; attempt: number; verdict: string | null }[];
    };
    const regeneratedRow = regeneratedBody.rows.find(
      (item) => item.wordId === id,
    );
    expect(regeneratedRow?.attempt).toBe(2);
    expect(regeneratedRow?.verdict).toBeNull();
    await expect(row.getByText(/previous attempt/)).toBeVisible();

    const regeneratedSpike = await page.request.get("/api/audio-spike");
    const regeneratedSpikeBody = (await regeneratedSpike.json()) as {
      entries: Record<string, unknown>;
    };
    expect(regeneratedSpikeBody.entries[TERM]).toBeUndefined();

    // --- pass: back into the served manifest ---
    await row.getByRole("button", { name: `Pass ${TERM}` }).click();
    await expect(page.getByText(/passed and returned/)).toBeVisible({
      timeout: 25_000,
    });
    expect(readManifest()[TERM]).toBeTruthy();

    const passedApi = await page.request.get("/api/audio-triage?level=1");
    const passedBody = (await passedApi.json()) as {
      rows: { wordId: number; verdict: string | null }[];
    };
    expect(
      passedBody.rows.find((item) => item.wordId === id)?.verdict,
    ).toBe("pass");

    const passedSpike = await page.request.get("/api/audio-spike");
    const passedSpikeBody = (await passedSpike.json()) as {
      entries: Record<string, unknown>;
    };
    expect(passedSpikeBody.entries[TERM]).toBeTruthy();
  } finally {
    await restore();
  }
});

test("[audio-triage] one row's fail draft never leaks into another row's save", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await loginFresh(page, "audio-triage-iso");

  // Two genuinely clean rows (no verdict, no carried history).
  const initial = await page.request.get("/api/audio-triage?level=1");
  const rows = (
    (await initial.json()) as {
      rows: {
        wordId: number;
        simplified: string;
        verdict: string | null;
        attempt: number;
        reasons: string[];
      }[];
    }
  ).rows;
  const a = rows.find(
    (row) => row.verdict === null && row.attempt === 1 && row.reasons.length === 0,
  );
  const b = rows.find(
    (row) =>
      row !== a && row.verdict === null && row.attempt === 1 && row.reasons.length === 0,
  );
  expect(a).toBeTruthy();
  expect(b).toBeTruthy();
  if (!a || !b) throw new Error("could not find two clean rows to triage");

  const manifest = readManifest();
  for (const row of [a, b]) {
    restoreState.push({
      term: row.simplified,
      wordId: row.wordId,
      manifestEntry: manifest[row.simplified],
      audio: readFileSync(
        path.join(process.cwd(), "public", "audio", "l1", `${row.wordId}.mp3`),
      ),
    });
  }

  try {
    await page.goto("/audio-triage");
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(505, {
      timeout: 30_000,
    });

    // Fail row A with a chip + comment.
    const rowA = page.locator(
      `[data-testid="triage-row"][data-word="${a.simplified}"]`,
    );
    await rowA.getByRole("button", { name: `Fail ${a.simplified}` }).click();
    await page.getByRole("button", { name: "noise artifact" }).click();
    await page.locator(`#triage-comment-${a.wordId}`).fill("A only");
    await page.getByRole("button", { name: "Save fail" }).click();
    await expect(
      page.getByText(new RegExp(`${a.simplified} marked failed`)),
    ).toBeVisible({ timeout: 25_000 });

    // Row B's fail panel must start EMPTY — nothing carried from A.
    const rowB = page.locator(
      `[data-testid="triage-row"][data-word="${b.simplified}"]`,
    );
    await rowB.getByRole("button", { name: `Fail ${b.simplified}` }).click();
    const panelB = page.locator(
      `[data-testid="triage-row"][data-word="${b.simplified}"] + tr`,
    );
    await expect(panelB).toBeVisible();
    await expect(panelB.locator("button[aria-pressed=true]")).toHaveCount(0);
    await expect(page.locator(`#triage-comment-${b.wordId}`)).toHaveValue("");

    // Saving B as-is records an empty fail — no cross-contamination.
    await page.getByRole("button", { name: "Save fail" }).click();
    await expect(
      page.getByText(new RegExp(`${b.simplified} marked failed`)),
    ).toBeVisible({ timeout: 25_000 });

    const after = await page.request.get("/api/audio-triage?level=1");
    const afterRows = (
      (await after.json()) as {
        rows: { wordId: number; verdict: string | null; reasons: string[]; comment: string | null }[];
      }
    ).rows;
    const bRow = afterRows.find((row) => row.wordId === b.wordId);
    expect(bRow?.verdict).toBe("fail");
    expect(bRow?.reasons).toEqual([]);
    expect(bRow?.comment).toBeNull();
  } finally {
    await restore();
  }
});

test("[audio-triage] batch 2 slices to 100 rows, keeps the working set, and counts live", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const { email } = await loginFresh(page, "audio-triage-batch");
  const localPart = email.split("@")[0];
  if (!localPart) throw new Error("missing actor local-part");

  await page.goto("/audio-triage");
  await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(505, {
    timeout: 30_000,
  });

  const response = await page.request.get("/api/audio-triage?level=1");
  const body = (await response.json()) as {
    rows: {
      wordId: number;
      simplified: string;
      verdict: string | null;
      attempt: number;
      inManifest: boolean;
    }[];
  };
  const target = body.rows
    .slice(100, 200)
    .find(
      (row) =>
        row.verdict === null && row.attempt === 1 && row.inManifest,
    );
  expect(target).toBeTruthy();
  if (!target) throw new Error("no clean batch-2 row to triage");

  const manifestEntry = readManifest()[target.simplified];
  expect(manifestEntry).toBeTruthy();
  restoreState.push({
    term: target.simplified,
    wordId: target.wordId,
    manifestEntry,
    audio: readFileSync(
      path.join(
        process.cwd(),
        "public",
        "audio",
        "l1",
        `${target.wordId}.mp3`,
      ),
    ),
  });

  try {
    const batch2 = page.getByRole("button", {
      name: /^Batch 2 · \d+\/100/,
    });
    await expect(batch2).toBeVisible();
    const beforeLabel = await batch2.innerText();
    const beforeMatch = beforeLabel.match(/Batch 2 · (\d+)\/100/);
    if (!beforeMatch) throw new Error(`unexpected batch chip: ${beforeLabel}`);
    const beforeTriaged = Number(beforeMatch[1]);

    await batch2.click();
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(100);
    const summary = page.getByTestId("batch-summary");
    await expect(summary).toContainText("Batch 2 of 6");
    await expect(summary).toContainText(/\d+ \/ 100 triaged/);

    const row = page.locator(
      `[data-testid="triage-row"][data-word="${target.simplified}"]`,
    );
    await expect(row).toBeVisible();

    await row
      .getByRole("button", { name: `Pass ${target.simplified}` })
      .click();
    await expect(page.getByText(/passed and returned/)).toBeVisible({
      timeout: 25_000,
    });

    // Working set holds: still 100 rows and the triaged row stays in place.
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(100);
    await expect(row).toBeVisible();
    await expect(row.locator("span", { hasText: /^PASS$/ })).toBeVisible();
    await expect(row.getByText(`by ${localPart}`)).toBeVisible();
    await expect(summary).toContainText(`by `);
    await expect(summary).toContainText(localPart);
    await expect(batch2).toContainText(
      `Batch 2 · ${beforeTriaged + 1}/100`,
    );

    // Clicking the active chip clears back to the whole level.
    await batch2.click();
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(505);
    await expect(page.getByTestId("batch-summary")).toHaveCount(0);
  } finally {
    await restore();
  }
});
