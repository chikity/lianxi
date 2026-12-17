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

test("[audio-triage] fail removes from manifest, API regenerate excludes, pass restores", async ({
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
    const regeneratedApi = await page.request.get("/api/audio-triage?level=1");
    const regeneratedBody = (await regeneratedApi.json()) as {
      rows: { wordId: number; attempt: number; verdict: string | null }[];
    };
    const regeneratedRow = regeneratedBody.rows.find(
      (item) => item.wordId === id,
    );
    expect(regeneratedRow?.attempt).toBe(2);
    expect(regeneratedRow?.verdict).toBeNull();

    // Reload to pick up the tooling-driven regeneration state.
    await page.reload();
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(505, {
      timeout: 30_000,
    });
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

test("[audio-triage] a batch slices rows, keeps the working set, and counts live", async ({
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

  // Live triagers consume clean rows, so the test picks the first batch that
  // still has one (and self-skips when L1 is fully triaged — a valid state).
  let batchIndex = 0;
  let batchSize = 0;
  let target:
    | (typeof body.rows)[number]
    | undefined;
  for (let start = 0; start < body.rows.length; start += 100) {
    const chunk = body.rows.slice(start, start + 100);
    const clean = chunk.find(
      (row) => row.verdict === null && row.attempt === 1 && row.inManifest,
    );
    if (clean) {
      batchIndex = start / 100 + 1;
      batchSize = chunk.length;
      target = clean;
      break;
    }
  }
  test.skip(!target, "no clean batch row left — L1 fully triaged");
  if (!target) return;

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
    await expect(summary).toContainText(`Batch ${batchIndex} of 6`);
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

    // Clicking the active chip clears back to the whole level.
    await batchChip.click();
    await expect(page.locator('[data-testid="triage-row"]')).toHaveCount(505);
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
    }[];
  };
  const target = body.rows[0];
  expect(target).toBeTruthy();
  if (!target) throw new Error("no first triage row");

  const rawManifest = readFileSync(MANIFEST_PATH, "utf8");
  restoreState.push({
    term: target.simplified,
    wordId: target.wordId,
    manifestEntry: readManifest()[target.simplified],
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
    const failedApi = await page.request.get("/api/audio-triage?level=1");
    const failedRows = (
      (await failedApi.json()) as {
        rows: { wordId: number; verdict: string | null }[];
      }
    ).rows;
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
    writeFileSync(MANIFEST_PATH, rawManifest);
  }
});
