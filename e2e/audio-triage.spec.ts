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

let restoreState:
  | {
      wordId: number;
      manifestEntry: unknown;
      audio: Buffer;
    }
  | null = null;

async function restore() {
  if (!restoreState) return;
  const { wordId: id, manifestEntry, audio } = restoreState;

  const manifest = readManifest();
  if (manifestEntry === undefined) delete manifest[TERM];
  else manifest[TERM] = manifestEntry;
  writeManifest(manifest);

  writeFileSync(
    path.join(process.cwd(), "public", "audio", "l1", `${id}.mp3`),
    audio,
  );

  await db().query(
    `insert into audio_triage
       (word_id, attempt, verdict, reasons, comment, updated_at)
     values ($1, 1, null, '[]'::jsonb, null, now())
     on conflict (word_id) do update
       set attempt = 1, verdict = null, reasons = '[]'::jsonb,
           comment = null, updated_at = now()`,
    [id],
  );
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
  restoreState = {
    wordId: id,
    manifestEntry: originalManifest,
    audio: readFileSync(audioPath),
  };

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
    restoreState = null;
  }
});
