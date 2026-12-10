# Manual QA — findings log

Fill in **Result** (✅ pass · ❌ fail · ⚠️ pass-with-concerns) and **Notes** for each case.
Anything ❌ becomes a bug report: copy the case ID + notes into the findings summary at the bottom.

| Field | Value |
|---|---|
| Tester | (you) |
| Date | 2026‑12‑10 |
| Build | `29c2634` (run `git rev-parse --short HEAD` if testing later) |
| Env | http://localhost:3100 · dev server + Docker Postgres |
| Test account | fresh email each pass; `demo@lianxi.test` for the long-history account |

**Known gaps — don't report these:** holiday days (distinct from freeze) are unbuilt; the same‑pinyin homographs 当/台/周/云/钟 are deferred; auth is a dev-only email placeholder (don't share the URL); 11 hsk30 words have no CEDICT headword match.

---

## A. Onboarding + placement

| ID | Case | Expected | Result | Notes |
|---|---|---|---|---|
| A1 | Fresh email → persona "I already know some" → probe step | 5 random words per HSK level, tap-to-toggle stickers | | |
| A2 | Tick 3+ in HSK 1 **and** 3+ in HSK 2 | Live hint reads "Looking like HSK 2" | | |
| A3 | Finish (Relaxed) → slip | Confirms HSK 2 placement + words set aside; the words pile then starts from HSK 2 material | | |
| A4 | Pace = **Relaxed** → study the words pile | Exactly **3 new words** per round (not 6). ⚠️ accounts onboarded before the fix need one re-run of Adjust setup | | |
| A5 | "Fresh start" persona | Skips the probe entirely | | |

## B. Study loop

| ID | Case | Expected | Result | Notes |
|---|---|---|---|---|
| B1 | Answer one **wrong** | Progress bar still advances; missed card returns later | | |
| B2 | Miss the **same card 3×** | "We'll set this one aside" slip; the round completes | | |
| B3 | **Refresh** mid-round | Counter resumes (not 0/N); previously-missed card returns | | |
| B4 | Answer 中国 / 谢谢 / 东西 correctly | Speaker button plays the Tingting placeholder audio | | |
| B5 | 哥哥's example sentence | Tint covers the full phrase "older brother" (not just "older") | | |
| B6 | 书在床上，不在地上 example | Partial washes; the second 在/上 left plain (no "the"-style false matches) | | |

## C. The four piles

| ID | Case | Expected | Result | Notes |
|---|---|---|---|---|
| C1 | Words pile | Lesson card → recall-first MC → feedback with examples | | |
| C2 | Hanzi pile — draw 一 in the practice paper | Stroke-graded quiz works; is ≤2-mistake strictness right for your mouse/trackpad? | | |
| C3 | Tones pile | `1 · 4`-style tone-sequence options | | |
| C4 | Sentences pile | Translation MC + the taped blank-slot question | | |
| C5 | **Freeze** the tones pile → thaw | Icy card, Study hidden; thaw → study works again | | |

## D. Search + sheets

| ID | Case | Expected | Result | Notes |
|---|---|---|---|---|
| D1 | Search `zhongguo` | Finds 中国 | | |
| D2 | Search `thank` | Finds 谢谢 | | |
| D3 | Hanzi tab, search `5` | 5-stroke characters | | |
| D4 | Tap a result → term sheet | Mastery chips; A bit / Well / Very well buttons adjust mastery | | |
| D5 | 简/繁 toggle | Quiz prompts + displays switch script | | |

## E. Judgment calls (no wrong answer — just record your take)

| ID | Question | Your take | Notes |
|---|---|---|---|
| E1 | Copy voice ("Nice one — that's it", "pen ready, memory first") — keep / soften / revoice? | | |
| E2 | Probe sampling — fair and representative, or drawing obscure words? | | |
| E3 | Tingting's tones as placeholder audio — tolerable until Breeze? | | |
| E4 | Anything visually off in the partial washes / taped blank slot / frozen card? | | |

---

## Findings summary

| ID | Severity (blocker / annoying / cosmetic) | What happened | Suggested fix (optional) |
|---|---|---|---|
| | | | |

*Prior passes' findings (for reference, all fixed & committed): exhaustive mark-known grid → placement probe (c02baa4-era); frozen progress bar on misses → attempts + 3-strikes valve; half-phrase tinting (哥哥 → "older") → span alignment; no-reuse/stopword wash failures (书在床上) → partial washes; rounds lost on refresh → session resume; Relaxed pace serving 6 → preset fix.*
