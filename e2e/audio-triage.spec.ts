import { expect, test } from "@playwright/test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { db, loginFresh } from "./helpers";

const MANIFEST_PATH = path.join(process.cwd(), "public", "audio", "manifest.json");

type Manifest = Record<string, unknown>;

type ApiRow = {
  wordId: number;
  simplified: string;
  verdict: string | null;
  attempt: number;
  reasons: string[];
  comment: string | null;
  locked: boolean;
  inManifest: boolean;
};

type PriorTriageRow = {
  attempt: number;
  verdict: string | null;
  reasons: string[];
  comment: string | null;
  triaged_by: number | null;
  locked_at: Date | string | null;
  updated_at: Date | string;
};

function readManifest(): Manifest {
  return JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as Manifest;
}

let restoreState: {
  term: string;
  wordId: number;
  priorRow: PriorTriageRow | null;
  audio: Buffer | null;
}[] = [];
let manifestBaseline: string | null = null;

async function snapshotWord(term: string, id: number) {
  if (restoreState.some((entry) => entry.wordId === id)) return;
  if (manifestBaseline === null) {
    manifestBaseline = readFileSync(MANIFEST_PATH, "utf8");
  }
  const result = await db().query(
    `select attempt, verdict, reasons, comment, triaged_by, locked_at, updated_at
       from audio_triage where word_id = $1`,
    [id],
  );
  const priorRow = (result.rows[0] as PriorTriageRow | undefined) ?? null;
  const audioPath = path.join(
    process.cwd(),
    "public",
    "audio",
    "l1",
    `${id}.mp3`,
  );
  const audio = existsSync(audioPath) ? readFileSync(audioPath) : null;
  restoreState.push({ term, wordId: id, priorRow, audio });
}

async function restore() {
  for (const entry of restoreState) {
    const { wordId: id, priorRow, audio } = entry;

    if (priorRow === null) {
      await db().query("delete from audio_triage where word_id = $1", [id]);
    } else {
      await db().query(
        `insert into audio_triage
           (word_id, attempt, verdict, reasons, comment, triaged_by, locked_at, updated_at)
         values ($1, $2, $3, $4::jsonb, $5, $6, $7, $8)
         on conflict (word_id) do update set
           attempt = excluded.attempt,
           verdict = excluded.verdict,
           reasons = excluded.reasons,
           comment = excluded.comment,
           triaged_by = excluded.triaged_by,
           locked_at = excluded.locked_at,
           updated_at = excluded.updated_at`,
        [
          id,
          priorRow.attempt,
          priorRow.verdict,
          JSON.stringify(priorRow.reasons ?? []),
          priorRow.comment,
          priorRow.triaged_by,
          priorRow.locked_at,
          priorRow.updated_at,
        ],
      );
    }

    if (audio !== null) {
      writeFileSync(
        path.join(process.cwd(), "public", "audio", "l1", `${id}.mp3`),
        audio,
      );
    }
  }
  if (restoreState.length > 0 && manifestBaseline !== null) {
    writeFileSync(MANIFEST_PATH, manifestBaseline);
  }
  restoreState = [];
  manifestBaseline = null;
}

async function fetchRows(page: import("@playwright/test").Page): Promise<ApiRow[]> {
  const response = await page.request.get("/api/audio-triage?level=1");
  expect(response.ok()).toBeTruthy();
  return ((await response.json()) as { rows: ApiRow[] }).rows;
}

test.afterAll(async () => {
  await restore();
});

test("[audio-triage] fail removes from manifest, API regenerate excludes, pass restores", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { userId } = await loginFresh(page, "audio-triage");
  expect(userId).toBeGreaterThan(0);

  const rowsBefore = await fetchRows(page);
  const activeCount = rowsBefore.filter((row) => !row.locked).length;
  const target = rowsBefore.find(
    (row) =>
      !row.locked &&
      row.verdict === null &&
      row.attempt === 1 &&
      row.inManifest,
  );
  test.skip(!target, "no clean active row available for the round-trip case");
  if (!target) return;
  const TERM = target.simplified;
  const id = target.wordId;
  await snapshotWord(TERM, id);

  try {
    await page.goto("/audio-triage");
    await expect(
      page.getByRole("heading", { name: "Audio triage" }),
    ).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(
      activeCount,
      { timeout: 30_000 },
    );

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

    const failedRows = await fetchRows(page);
    const failedRow = failedRows.find((item) => item.wordId === id);
    expect(failedRow?.verdict).toBe("fail");
    expect(failedRow?.reasons).toContain("noise artifact");
    expect(failedRow?.comment).toBe("hiss at 0.3 s");

    const failedSpike = await page.request.get("/api/audio-spike");
    const failedSpikeBody = (await failedSpike.json()) as {
      entries: Record<string, unknown>;
    };
    expect(failedSpikeBody.entries[TERM]).toBeUndefined();

    // --- regenerate via API (the UI intentionally exposes no regenerate):
    // attempt 2, verdict null, still excluded ---
    const regenerateResponse = await page.request.post(
      "/api/audio-triage/regenerate",
      { data: { wordIds: [id] } },
    );
    expect(regenerateResponse.ok()).toBeTruthy();
    const regenerateBody = (await regenerateResponse.json()) as {
      results: { wordId: number; ok: boolean; attempt?: number }[];
    };
    expect(regenerateBody.results[0]).toMatchObject({
      wordId: id,
      ok: true,
      attempt: 2,
    });

    expect(readManifest()[TERM]).toBeUndefined();
    const regeneratedRows = await fetchRows(page);
    const regeneratedRow = regeneratedRows.find(
      (item) => item.wordId === id,
    );
    expect(regeneratedRow?.attempt).toBe(2);
    expect(regeneratedRow?.verdict).toBeNull();

    // Reload to pick up the tooling-driven regeneration state.
    await page.reload();
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(
      activeCount,
      { timeout: 30_000 },
    );
    await expect(
      row.getByText(/previous attempt/).filter({ visible: true }),
    ).toBeVisible();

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

    const passedRows = await fetchRows(page);
    expect(
      passedRows.find((item) => item.wordId === id)?.verdict,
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

  // Two genuinely clean ACTIVE rows (no verdict, no carried history).
  const allRows = await fetchRows(page);
  const activeRows = allRows.filter((row) => !row.locked);
  const activeCount = activeRows.length;
  const a = activeRows.find(
    (row) =>
      row.verdict === null &&
      row.attempt === 1 &&
      row.reasons.length === 0,
  );
  const b = activeRows.find(
    (row) =>
      row !== a &&
      row.verdict === null &&
      row.attempt === 1 &&
      row.reasons.length === 0,
  );
  test.skip(!a || !b, "fewer than two clean active rows available");
  if (!a || !b) return;
  await snapshotWord(a.simplified, a.wordId);
  await snapshotWord(b.simplified, b.wordId);

  try {
    await page.goto("/audio-triage");
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(
      activeCount,
      { timeout: 30_000 },
    );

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

    const afterRows = await fetchRows(page);
    const bRow = afterRows.find((row) => row.wordId === b.wordId);
    expect(bRow?.verdict).toBe("fail");
    expect(bRow?.reasons).toEqual([]);
    expect(bRow?.comment).toBeNull();
  } finally {
    await restore();
  }
});

test("[audio-triage] a batch slices rows, keeps the working set, and counts live", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const { email } = await loginFresh(page, "audio-triage-batch");
  const localPart = email.split("@")[0];
  if (!localPart) throw new Error("missing actor local-part");

  const allRows = await fetchRows(page);
  const activeCount = allRows.filter((row) => !row.locked).length;
  const totalBatches = Math.ceil(allRows.length / 100);

  // Live triagers consume clean rows, so the test picks the first batch that
  // still has a clean ACTIVE row (and self-skips when none remain).
  let batchIndex = 0;
  let batchSize = 0;
  let target: ApiRow | undefined;
  for (let start = 0; start < allRows.length; start += 100) {
    const activeChunk = allRows
      .slice(start, start + 100)
      .filter((row) => !row.locked);
    const clean = activeChunk.find(
      (row) => row.verdict === null && row.attempt === 1 && row.inManifest,
    );
    if (clean) {
      batchIndex = start / 100 + 1;
      batchSize = activeChunk.length;
      target = clean;
      break;
    }
  }
  test.skip(!target, "no clean active batch row left — L1 fully triaged");
  if (!target) return;
  await snapshotWord(target.simplified, target.wordId);

  try {
    await page.goto("/audio-triage");
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(
      activeCount,
      { timeout: 30_000 },
    );

    const batchChip = page.getByRole("button", {
      name: new RegExp(`^Batch ${batchIndex} · \\d+\\/${batchSize}`),
    });
    await expect(batchChip).toBeVisible();
    const beforeLabel = await batchChip.innerText();
    const beforeMatch = beforeLabel.match(
      new RegExp(`Batch ${batchIndex} · (\\d+)\\/${batchSize}`),
    );
    if (!beforeMatch) throw new Error(`unexpected batch chip: ${beforeLabel}`);
    const beforeTriaged = Number(beforeMatch[1]);

    await batchChip.click();
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(
      batchSize,
    );
    const summary = page.getByTestId("batch-summary");
    await expect(summary).toContainText(`Batch ${batchIndex} of ${totalBatches}`);
    await expect(summary).toContainText(
      new RegExp(`\\d+ \\/ ${batchSize} triaged`),
    );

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

    // Working set holds: same row count and the triaged row stays in place.
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(
      batchSize,
    );
    await expect(row).toBeVisible();
    await expect(row.locator("span", { hasText: /^PASS$/ })).toBeVisible();
    await expect(
      row.getByText(`by ${localPart}`).filter({ visible: true }),
    ).toBeVisible();
    await expect(summary).toContainText(`by `);
    await expect(summary).toContainText(localPart);
    await expect(batchChip).toContainText(
      `Batch ${batchIndex} · ${beforeTriaged + 1}/${batchSize}`,
    );

    // Clicking the active chip clears back to the whole active level.
    await batchChip.click();
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(
      activeCount,
    );
    await expect(page.getByTestId("batch-summary")).toHaveCount(0);
  } finally {
    await restore();
  }
});

test("[audio-triage] mobile 390px cards keep play/pass/fail in view with no horizontal scroll", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await loginFresh(page, "audio-triage-mobile");

  const allRows = await fetchRows(page);
  const activeRows = allRows.filter((row) => !row.locked);
  const target = activeRows[0];
  test.skip(!target, "no active rows left to display on mobile");
  if (!target) return;
  await snapshotWord(target.simplified, target.wordId);

  try {
    await page.goto("/audio-triage");
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(
      activeRows.length,
      { timeout: 30_000 },
    );
    const firstRow = page.locator('[data-testid="triage-row"]').first();
    await expect(firstRow).toBeVisible();
    expect(await firstRow.getAttribute("data-word")).toBe(target.simplified);

    const metrics = await page.evaluate(() => ({
      scrollWidth:
        document.scrollingElement?.scrollWidth ??
        document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 1);

    const rects = await firstRow.evaluate((row) => {
      const labels = ["Play ", "Pass ", "Fail "];
      return labels.map((prefix) => {
        const button = Array.from(row.querySelectorAll("button")).find(
          (candidate) =>
            (candidate.getAttribute("aria-label") ?? "").startsWith(prefix),
        );
        if (!button) return { prefix, missing: true };
        const rect = button.getBoundingClientRect();
        return {
          prefix,
          missing: false,
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height,
        };
      });
    });

    for (const rect of rects) {
      expect(rect.missing).toBe(false);
      if (rect.missing) continue;
      expect(rect.left).toBeGreaterThanOrEqual(0);
      expect(rect.right).toBeLessThanOrEqual(390 + 1);
      expect(rect.top).toBeGreaterThanOrEqual(0);
      expect(rect.bottom).toBeLessThanOrEqual(844 + 1);
      expect(rect.width).toBeGreaterThanOrEqual(44);
      expect(rect.height).toBeGreaterThanOrEqual(44);
    }

    await firstRow
      .getByRole("button", { name: `Pass ${target.simplified}` })
      .click();
    await expect(page.getByText(/passed and returned/)).toBeVisible({
      timeout: 25_000,
    });
    await expect(firstRow).toHaveClass(/bg-pistachio\/40/);

    // On a phone, Fail is DIRECT — no reason panel, straight to failed.
    await firstRow
      .getByRole("button", { name: `Fail ${target.simplified}` })
      .click();
    await expect(
      page.getByText(new RegExp(`${target.simplified} marked failed`)),
    ).toBeVisible({ timeout: 25_000 });
    await expect(firstRow).toHaveClass(/bg-pink\/40/);
    await expect(page.locator(`#triage-comment-${target.wordId}`)).toHaveCount(
      0,
    );
    const failedRows = await fetchRows(page);
    expect(failedRows.find((row) => row.wordId === target.wordId)?.verdict).toBe(
      "fail",
    );

    const after = await page.evaluate(() => ({
      scrollWidth:
        document.scrollingElement?.scrollWidth ??
        document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(after.scrollWidth).toBeLessThanOrEqual(after.innerWidth + 1);
  } finally {
    await restore();
  }
});

test("[audio-triage] locked rows vanish and empty-reason rechecks still tint pending", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await loginFresh(page, "audio-triage-round");

  const allRows = await fetchRows(page);
  const activeRows = allRows.filter((row) => !row.locked);
  const passRow = activeRows.find((row) => row.verdict === "pass");
  const other = activeRows.find(
    (row) => row.wordId !== passRow?.wordId,
  );
  test.skip(!passRow || !other, "need one active pass row and one other active row");
  if (!passRow || !other) return;

  await snapshotWord(passRow.simplified, passRow.wordId);
  await snapshotWord(other.simplified, other.wordId);

  const lockedBefore = allRows.filter((row) => row.locked).length;
  const activeBefore = activeRows.length;
  const passIndex = allRows.findIndex((row) => row.wordId === passRow.wordId);
  const batchNo = Math.floor(passIndex / 100) + 1;
  const batchSlice = allRows.slice((batchNo - 1) * 100, batchNo * 100);
  const newBatchActive =
    batchSlice.filter((row) => !row.locked).length - 1;
  const newLocked = lockedBefore + 1;

  try {
    await db().query(
      "update audio_triage set locked_at = now() where word_id = $1",
      [passRow.wordId],
    );
    await db().query(
      `insert into audio_triage
         (word_id, attempt, verdict, reasons, comment, triaged_by, locked_at, updated_at)
       values ($1, 2, null, '[]'::jsonb, null, null, null, now())
       on conflict (word_id) do update set
         attempt = 2, verdict = null, reasons = '[]'::jsonb,
         comment = null, locked_at = null, updated_at = now()`,
      [other.wordId],
    );

    await page.goto("/audio-triage");
    await expect(
      page.getByRole("heading", { name: "Audio triage" }),
    ).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(
      activeBefore - 1,
      { timeout: 30_000 },
    );

    // Locked pass rows vanish from every triage view.
    await expect(
      page.locator(
        `[data-testid="triage-row"][data-word="${passRow.simplified}"]`,
      ),
    ).toHaveCount(0);

    const countsLine = page.locator('[aria-live="polite"]').filter({
      visible: true,
    });
    await expect(countsLine).toContainText(`${newLocked} locked`);

    // Null verdict at attempt 2 tints pending even with no reasons/comment;
    // the previous-attempt note stays absent without those details.
    const pendingRow = page.locator(
      `[data-testid="triage-row"][data-word="${other.simplified}"]`,
    );
    await expect(pendingRow).toBeVisible();
    await expect(pendingRow).toHaveClass(/bg-butter-light\/60/);
    await expect(pendingRow.getByText(/previous attempt/)).toHaveCount(0);

    const batchChip = page
      .locator('[data-testid="batch-chip"]')
      .filter({ hasText: new RegExp(`^Batch ${batchNo} ·`) });
    if (newBatchActive === 0) {
      await expect(batchChip).toContainText("✓ done");
    } else {
      await expect(batchChip).toContainText(`/${newBatchActive}`);
    }
  } finally {
    await restore();
  }
});
