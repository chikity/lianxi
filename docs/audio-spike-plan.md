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
