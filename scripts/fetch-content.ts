/**
 * Download and decompress CC-CEDICT into content/raw/cedict.txt.
 *
 * Idempotent: if the decompressed file already exists, the download is skipped.
 * Run with: npm run content:fetch
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const CEDICT_URL =
  "https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const outPath = join(repoRoot, "content", "raw", "cedict.txt");

async function main(): Promise<void> {
  if (existsSync(outPath)) {
    console.log(`[fetch] ${outPath} already exists — skipping download.`);
    return;
  }

  console.log(`[fetch] downloading ${CEDICT_URL}`);
  const res = await fetch(CEDICT_URL);
  if (!res.ok) {
    throw new Error(`[fetch] HTTP ${res.status} ${res.statusText} for ${CEDICT_URL}`);
  }
  const gz = Buffer.from(await res.arrayBuffer());
  console.log(`[fetch] downloaded ${gz.byteLength.toLocaleString()} bytes (gzip)`);

  const text = gunzipSync(gz);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, text);
  console.log(
    `[fetch] wrote ${outPath} (${text.byteLength.toLocaleString()} bytes decompressed)`,
  );
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
