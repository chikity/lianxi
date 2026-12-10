# Manual QA — findings log

Fill in **Result** (✅ pass · ❌ fail · ⚠️ pass-with-concerns) and **Notes** for each case.
Anything ❌ becomes a bug report: copy the case ID + notes into the findings summary at the bottom.

Rows tagged **🤖 automated** are covered by Playwright (`npm run test:e2e`); section E is the only manual remainder.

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
| A1 | Fresh email → persona "I already know some" → probe step | 5 random words per HSK level, tap-to-toggle stickers | 🤖 automated — e2e/onboarding.spec.ts | |
| A2 | Tick 3+ in HSK 1 **and** 3+ in HSK 2 | Live hint reads "Looking like HSK 2" | 🤖 automated — e2e/onboarding.spec.ts | |
| A3 | Finish (Relaxed) → slip | Confirms HSK 2 placement + words set aside; the words pile then starts from HSK 2 material | 🤖 automated — e2e/onboarding.spec.ts | Also asserts no marked HSK1 sample appears in the first round. |
| A4 | Pace = **Relaxed** → study the words pile | Exactly **3 new words** per round (not 6). ⚠️ accounts onboarded before the fix need one re-run of Adjust setup | 🤖 automated — e2e/onboarding.spec.ts | |
| A5 | "Fresh start" persona | Skips the probe entirely | 🤖 automated — e2e/onboarding.spec.ts | |

## B. Study loop

| ID | Case | Expected | Result | Notes |
|---|---|---|---|---|
| B1 | Answer one **wrong** | Progress bar still advances; missed card returns later | 🤖 automated — e2e/study-loop.spec.ts | Wrong option picked deterministically from the session snapshot. |
| B2 | Miss the **same card 3×** | "We'll set this one aside" slip; the round completes | 🤖 automated — e2e/study-loop.spec.ts | |
| B3 | **Refresh** mid-round | Counter resumes (not 0/N); previously-missed card returns | 🤖 automated — e2e/study-loop.spec.ts | |
| B4 | Answer 中国 / 谢谢 / 东西 correctly | Speaker button plays the Tingting placeholder audio | 🤖 automated — e2e/study-loop.spec.ts | Asserts the sample-audio button and `/audio/spike/*.wav` src; sound quality is E6. |
| B5 | 哥哥's example sentence | Tint covers the full phrase "older brother" (not just "older") | 🤖 automated — e2e/study-loop.spec.ts | |
| B6 | 书在床上，不在地上 example | Partial washes; the second 在/上 left plain (no "the"-style false matches) | 🤖 automated — e2e/study-loop.spec.ts | e2e asserts one 在 wash + no "the" wash. The single 上 token is still tinted by the current aligner — flagged as a possible gap. |

## C. The four piles

| ID | Case | Expected | Result | Notes |
|---|---|---|---|---|
| C1 | Words pile | Lesson card → recall-first MC → feedback with examples | 🤖 automated — e2e/piles.spec.ts | |
| C2 | Hanzi pile — draw 一 in the practice paper | Stroke-graded quiz works; is ≤2-mistake strictness right for your mouse/trackpad? | 🤖 automated — e2e/piles.spec.ts | Render + a scripted stroke submission are automated; strictness feel is E5. |
| C3 | Tones pile | `1 · 4`-style tone-sequence options | 🤖 automated — e2e/piles.spec.ts | Uses a two-syllable review so options are exactly `N · N`. |
| C4 | Sentences pile | Translation MC + the taped blank-slot question | 🤖 automated — e2e/piles.spec.ts | Blank slot seeded as a due review. |
| C5 | **Freeze** the tones pile → thaw | Icy card, Study hidden; thaw → study works again | 🤖 automated — e2e/piles.spec.ts | |

## D. Search + sheets

| ID | Case | Expected | Result | Notes |
|---|---|---|---|---|
| D1 | Search `zhongguo` | Finds 中国 | 🤖 automated — e2e/search-sheets.spec.ts | |
| D2 | Search `thank` | Finds 谢谢 | 🤖 automated — e2e/search-sheets.spec.ts | |
| D3 | Hanzi tab, search `5` | 5-stroke characters | 🤖 automated — e2e/search-sheets.spec.ts | |
| D4 | Tap a result → term sheet | Mastery chips; A bit / Well / Very well buttons adjust mastery | 🤖 automated — e2e/search-sheets.spec.ts | Asserts "Well" stamps Lv 6 chips. |
| D5 | 简/繁 toggle | Quiz prompts + displays switch script | 🤖 automated — e2e/search-sheets.spec.ts | |

## E. Manual remainder (judgment calls only)

| ID | Question | Your take | Notes |
|---|---|---|---|
| E1 | Copy voice ("Nice one — that's it", "pen ready, memory first") — keep / soften / revoice? | | |
| E2 | Probe sampling — fair and representative, or drawing obscure words? | | |
| E3 | Tingting's tones as placeholder audio — tolerable until Breeze? | | |
| E4 | Anything visually off in the partial washes / taped blank slot / frozen card? | | |
| E5 | Handwriting strictness feel on a real mouse/trackpad — is the ≤2-mistake threshold comfortable? | | |
| E6 | Does the placeholder audio sound acceptable until Breeze? | | |

---

## Findings summary

| ID | Severity (blocker / annoying / cosmetic) | What happened | Suggested fix (optional) |
|---|---|---|---|
| | | | |
| | | | |
| | | | |
| | | | |
| | | | |
| | | | |
| | | | |
| | | | |
| | | | |

*Prior passes' findings (for reference, all fixed & committed): exhaustive mark-known grid → placement probe (c02baa4-era); frozen progress bar on misses → attempts + 3-strikes valve; half-phrase tinting (哥哥 → "older") → span alignment; no-reuse/stopword wash failures (书在床上) → partial washes; rounds lost on refresh → session resume; Relaxed pace serving 6 → preset fix.*
