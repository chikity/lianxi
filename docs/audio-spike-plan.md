# Breeze TTS Audio Spike — MVP test generation

**Purpose:** generate a few dozen HSK1 vocab audio files locally (dev's Mac Breeze TTS repo) to (a) judge Breeze TTS 2's Mandarin quality, (b) prove the in‑app playback slot, and (c) feed the P1 audio‑sourcing decision with real evidence instead of leaderboard claims.

**License posture:** local/self‑hosted generation during local beta = compliant use of the non‑commercial weights license. Commercial/public launch still needs BreezeBlue's paid API (batch‑generate once, cache files) or an engine swap — recorded in `docs/p0-mvp-spec.md` §7.

**Repo‑agnostic:** the plan only assumes your local repo can output audio files (official Breeze inference is Linux/CUDA, so a Mac setup is likely the MLX port — doesn't matter). Take **24 kHz mono WAV** and convert per §3.

---

## 1. Test word list (30 words + 2 sentences)

Chosen to hit every phenomenon that will make or break Breeze for this app:

| # | Word | Pinyin | What it tests |
|---|---|---|---|
| 1 | 你好 | nǐ hǎo | 3‑3 sandhi (→ ní hǎo) — the classic failure case |
| 2 | 很好 | hěn hǎo | 3‑3 sandhi again |
| 3 | 不好意思 | bù hǎo yìsi | 不 sandhi (bù→bú before 4th tone); 4‑char length |
| 4 | 一点儿 | yìdiǎnr | 一 tone change + 儿化 |
| 5 | 哪儿 | nǎr | 儿化 alone |
| 6 | 妈妈 | māma | tone 1 + neutral tone |
| 7 | 爸爸 | bàba | tone 4 + neutral |
| 8 | 学生 | xuésheng | tone 2 + neutral |
| 9 | 我们 | wǒmen | tone 3 + neutral |
| 10 | 谢谢 | xièxie | tone 4 + neutral |
| 11 | 老师 | lǎoshī | 3‑1 sequence |
| 12 | 中国 | zhōngguó | 1‑2 sequence |
| 13 | 银行 | yínháng | polyphone 行 (must read háng, not xíng) |
| 14 | 电话 | diànhuà | 4‑4 |
| 15 | 电脑 | diànnǎo | 4‑3 |
| 16 | 电视 | diànshì | 4‑4 |
| 17 | 图书馆 | túshūguǎn | 3‑syllable, ends 3rd tone |
| 18 | 星期一 | xīngqīyī | 一 at end of word = citation tone yī |
| 19 | 明天 | míngtiān | 2‑1 |
| 20 | 昨天 | zuótiān | 2‑1 |
| 21 | 手机 | shǒujī | 3‑1 |
| 22 | 咖啡 | kāfēi | loanword, 1‑1 |
| 23 | 五 | wǔ | citation tone 3, isolated |
| 24 | 七 | qī | citation tone 1 |
| 25 | 十 | shí | citation tone 2 |
| 26 | 二 | èr | citation tone 4 |
| 27 | 水 | shuǐ | isolated 3rd |
| 28 | 书 | shū | isolated 1st |
| 29 | 去 | qù | isolated 4th |
| 30 | 再见 | zàijiàn | everyday phrase, 4‑4 |
| S1 | 你好吗？ | nǐ hǎo ma? | sentence prosody + neutral 吗 |
| S2 | 我是学生。 | wǒ shì xuésheng. | sentence prosody + neutral ending |

Coverage: all citation tones · neutral tone · 3‑3 sandhi · 一/不 sandhi · 儿化 · polyphone · 1‑4 syllables · isolated words vs sentences.

## 2. Generation notes

- **One consistent "house voice":** use Voice Design with a fixed natural‑language instruction (e.g. 「一位温柔自信的年轻女性，声音清晰，语速适中，发音标准」) and record the exact instruction + any seed in the manifest, so a full HSK1–3 batch later sounds identical. Generate 2–3 candidate voices on 3–4 words first, pick one, then run the full list.
- Generate each word as an **isolated utterance** (no sentence prosody), each sentence naturally.
- Suggested voice‑direction check: also try `--cfg-scale 4`‑equivalent in your repo for stronger instruction‑following.

## 3. Post‑processing

```
for f in *.wav:
  ffmpeg -i $f -af loudnorm=I=-16:TP=-1.5:LRA=11 -ar 24000 -ac 1 out.mp3   # normalize, 24 kHz mono
```
- Trim leading/trailing silence; export mono MP3 (~48 kbps) — small enough to bundle.
- **Naming:** `public/audio/spike/{pinyin-slug}.mp3` (e.g. `nihao.mp3`, `yidianr.mp3`).
- **Manifest:** `public/audio/spike/manifest.json` — `{ "你好": { "file": "nihao.mp3", "pinyin": "nǐ hǎo", "voice": "<instruction/seed>" }, ... }` — the app reads this, not the filesystem.

## 4. App integration (tiny)

- Answer panels already reserve the audio slot (`audio_url?` nullable on `words`).
- Behind `FF_AUDIO_SPIKE`: for terms present in the manifest, set `audio_url` and render the speaker button; everyone else stays audio‑silent. No other UI change — this validates the slot, not a feature.
- Optional: replay button + a "beta audio" label so testers know it's samples.

## 5. What to listen for (record verdicts here when done)

1. 3‑3 sandhi rendered naturally (你好/很好 → rising‑then‑3rd, not two full 3rd tones)
2. 不→bú and 一 tone changes correct
3. 儿化 natural, not over‑pronounced
4. 银行 read **yínháng**
5. Citation tones on isolated words crisp and undisputed
6. Voice/timbre/volume consistent across all files
7. No clipping, artifacts, or breathing noise
8. Sentence prosody natural for S1/S2

| Criterion | Pass? | Notes |
|---|---|---|
| 1. 3‑3 sandhi | ☐ | |
| 2. 一/不 changes | ☐ | |
| 3. 儿化 | ☐ | |
| 4. Polyphone 行 | ☐ | |
| 5. Citation tones | ☐ | |
| 6. Consistency | ☐ | |
| 7. Clean audio | ☐ | |
| 8. Prosody | ☐ | |

**Verdict (feeds P1 sourcing):** ☐ Breeze is the P1 choice · ☐ keep Browsing alternatives · ☐ human recordings required

---

## 6. Execution record (2026-12-11)

- **Engine:** local Breeze TTS 2, MLX backend (`breeze-tts2-fast-streaming-api`) on the dev Mac; HTTP speech endpoint returns raw s16le PCM, wrapped/encoded by the pipeline.
- **House voice:** designed via Voice Design, then registered as a saved voice **`lianxi`** on the local server (18.3s reference) so every file shares one speaker; seed pinned at 1226. The locked instruction (recorded in the manifest `_meta.voice.instruction` and `scripts/generate-audio.ts`):
  「一位温柔自信的年轻女性，声音清晰明亮，语气亲切耐心，像一位鼓励学生的中文老师。她使用标准普通话，声调饱满准确，语速适中偏慢，方便学习者听清每个音节。发音字正腔圆，咬字清晰，整体感觉温暖而专业。」
- **Pipeline:** `npm run audio:generate` (`scripts/generate-audio.ts`) — per word: Breeze PCM → silence-trim → loudnorm (§3) → mono 24 kHz MP3 @ 48 kbps. Idempotent/resumable; failed words regenerate on the next run.
- **Naming deviation from §3:** files are id-keyed `public/audio/l1/{wordId}.mp3` (pinyin slugs collide on homophones); the root manifest `public/audio/manifest.json` keeps the planned entry shape (file/pinyin + hsk, voice provenance in `_meta`) and supersedes `public/audio/spike/` — the Tingting placeholder files were deleted once the same terms had real audio.
- **Batch 1:** all 505 HSK 1 word rows, including every §1 test word and all 8 placeholder terms. The §1 phenomena (3-3 sandhi, 一/不 changes, 儿化, 银行 polyphone, citation tones) are all present in the batch — validate through the app's speaker button in study rounds or term sheets.
- **Voice verdict (2026-12‑11, user listening pass):** **A — the slow teaching voice — is the house voice** (registered `lianxi-slow`; the normal-speed `lianxi` reference is retired for content). The 0.85× atempo stretch (B) was rejected. Complementing it: a **male companion voice** for ear‑fatigue variety — after five auditions, **`lianxi-m-pod` (podcast register, natural conversational delivery) is the male house voice**. Audition lessons recorded: (1) instruction changes redraw the whole speaking style — speed is a knob (atempo), not a prompt; (2) atempo cannot fix baked‑in style; (3) demo‑teacher reference framing primes over‑enunciation — a neutral narrative reference with softer cfg draws natural delivery. **Deployment (decided 2026‑12‑11): parity split — odd word ids female (`lianxi-slow`), even male (`lianxi-m-pod`) — stable per word, alternating across the study stream; the both‑voices‑per‑word option stays open later (needs only complement‑file generation).** Voice assets + restore protocol: `scripts/audio-voices/` (§8). Still pending: the §5 criteria table on the final batch, and sentence audio (S1/S2 style) — deferred to the sentence-audio arc.

---

## 7. Audio triage system (planned — not built)

**Known issue (2026‑12‑11, user listening pass):** some generations carry noise artifacts. Bad files must never reach learners, so generation is only half the pipeline — the other half is human triage + regeneration until clean.

**Shape (user-specified):** a web table per batch — vocab (simplified), pinyin, inline play button — with **pass / fail** per row; failed files regenerate; repeat until the batch is clean.

**Design notes:**

- **Comments box — yes, but two-tier.** Pass/fail alone drives the regeneration loop, but the aggregate *reasons* are where the value is: a small set of structured failure chips (noise artifact · wrong tone/pronunciation · too fast · abrupt end · truncated · other) gives per-batch stats and pattern detection (e.g. artifacts clustering on short isolated syllables would implicate the loudnorm/trim filter chain, not the codec generation; random scatter implicates the generation itself). A free-text comment stays available for what the chips miss ("hiss at 0.3 s"), but optional and never required — one-tap triage keeps the loop survivable at 505+ rows.
- **Seed rotation on regeneration.** The pipeline pins seed 1226 for reproducibility — which means a failed file regenerated with the same settings reproduces the *same* artifact. Regeneration must deliberately vary the seed per attempt (and record the per-file seed in the manifest `_meta`, so provenance stays exact and a clean file can be reproduced on demand).
- **Verdict storage:** keyed by (word id, voice/settings, attempt) — a JSON sidecar next to the manifest or a small DB table; only "pass" verdicts belong in the served manifest.
- **Operator regeneration (2026-12-17):** the triage UI is judgement-only (no regenerate buttons) — `npm run audio:regen-failed [-- --level N | --dry-run | --words 2,6]` finds every verdict=fail row and drives the regenerate API (seed 1226 + attempt·1000, attempt bump, row back to untriaged, out of the manifest until re-passed). Requires the dev server on :3100 and Breeze on :8080 (`breeze-run`); fails fast with an actionable message when Breeze is down.
- **UI surface:** dev-only route or static page like the A/B preview (which is the embryonic version of this table — play + verdict columns); triage UI generalizes it to pass/fail + chips + comment + regenerate-failed button.

Built (2026-12-11): /audio-triage (page + API), audio_triage table; regenerate = seed 1226 + attempt·1000, parity voices; manifest serves pass + original-untriaged only.
Collaborative triage (2026-12-17): batches of 100 per level (client-derived), per-verdict attribution (audio_triage.triaged_by), batch board shows progress + triagers; the global manifest/fails queue consolidates across accounts.
Round model (2026-12-18): audio_triage.locked_at + npm run audio:next-round (lock passes → regenerate fails → attempt+1); locked rows vanish from all triage views so the next pass shows only the regenerated queue; batch numbering stable (id-ordered 100-chunks, counters over active rows).
Anti-babble (2026-12-18): trailing-artifact detector (duration vs syllables + post-pause sound onset) with deterministic seed-rotation retry (1226 + k·17) in both generators; max_new_tokens proven ineffective (byte-identical capped/uncapped).

---

## 8. Reproducibility — the voice is a file, not a prompt

The instruction lottery runs exactly once, at the reference draw; the winner is frozen as a server‑saved `.voice.json` (deterministic codec codes) plus its source reference WAV, both archived in `scripts/audio-voices/` with a restore protocol in its README. Recreating a chosen voice on any fresh server = copy the voice file back (or re‑register the archived WAV — voice ids encode deterministically from the audio bytes, so the same WAV yields the same voice). Per‑word audio is reproducible given the voice asset + seed 1226 + the pinned MLX weights revision + the ffmpeg chain in `scripts/generate-audio.ts`.

**Never re‑roll a chosen style from its instruction text** — every audition lesson in §6 is a story about what happens when you do.
