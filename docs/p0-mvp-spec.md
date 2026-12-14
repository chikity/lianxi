# 练习 Lianxi — P0 Web MVP Spec

**Decisions feeding this spec** (2026‑12‑09): simplified script default with traditional toggle · audience = international English‑speaking learners · v1 = web MVP · **v1 ships without audio** (P1 leaning: Breeze TTS 2 — license fine for local beta; resolve before commercial launch) · mascot = designer's original creature, identity TBD · handwriting = Hanzi Writer behind a flag, keep/drop gate at M4 · **AI‑ambivalent** (no anti‑AI brand) · **study‑flow parity (user review, 2026‑12‑09): new‑term lesson cards before questions + MC‑default quizzes; typed pinyin becomes an opt‑in mode**.
**Source of scope:** every **P0** row in `docs/feature-parity-checklist.md` (§3 A–N). Items marked ⚠️ there remain unverified against a live renshuu account; engine constants below are renshuu‑*inspired* defaults, tunable.

---

## 1. Goals & non‑goals

**Goals — by the end of P0 a learner can:**
1. Onboard via mascot Q&A (persona → HSK level / textbook / self‑assessed) and bulk‑mark known material
2. Study HSK 1–3 words (~2,245 cumulative) + ~1,200 core hanzi via mastery‑based SRS quizzes
3. Answer via multiple choice, typed pinyin (tone‑aware), and IME hanzi typing
4. Look up any word/hanzi, and tap any term anywhere to see mastery + actions
5. See progress: dashboard due‑counts, mastery distribution, heatmap, XP, daily challenges

**Non‑goals (defer, per the phase table):** grammar library · sentence bank · games · community · native apps · Pro · Text Analyzer · worksheets · handwriting recognition (feature‑flagged with an M4 keep/drop gate — §6) · **audio (decided out of v1 — §7)** · images per word · TOCFL/YCT paths.

---

## 2. Core user flows

- **Onboarding:** mascot asks "How are you learning?" → exam (HSK level) / textbook (HSK Standard Course + chapter) / self‑study (skill bands) → builds starter schedules (words, hanzi, pinyin‑and‑tones) → optional bulk mark‑known ("jump in where you belong")
- **Daily loop:** dashboard (per‑schedule due counts + "Study" button) → quiz rounds → answer‑info panel (pinyin, tone diagram — audio replay arrives at P1, examples when present) → wrong answers re‑asked until correct → session ends with XP + daily‑challenge progress + heatmap update
- **Lookup:** search (hanzi / pinyin fuzzy / English) → term page (mastery state, add to schedule, block, adjust mastery, StudyPad save) · hover/tap popup available on quiz answers and term pages everywhere

---

## 3. Core data model (minimum viable)

```
users(id, email, auth, settings_json, xp, level, created_at)
terms ─ global dictionary, NOT owned by schedules:
  words(id, simplified, traditional, pinyin[], tones[], definitions[],
        hsk_level, part_of_speech, frequency_rank, audio_url?, stroke_data?)
  hanzi(id, char, traditional_char, readings[], meanings[], stroke_count,
        stroke_order_svg, components[], frequency_rank, hsk_level)
  (grammar/sentence tables arrive in P1 — keep IDs reserved)
mastery_states(user_id, term_id, term_type, vector, level 0–9,
               due_date, last_studied_at, correct_count, wrong_count)
schedules(id, user_id, name, term_type, settings_json: quiz_size,
          daily_goal, new_per_quiz, max_new_day, max_new_week,
          pace_preset, reviews_first, frozen, holiday_days[])
schedule_terms(schedule_id, term_id, position, lesson_group?)
question_logs(user_id, term_id, vector, asked_at, correct, answer_given)
dailies(user_id, date, challenges_json, progress)
```

**Invariant (renshuu pillar #1):** mastery lives on `(user, term, vector)` — never on a schedule. Schedules only reference terms; duplicates across schedules quiz once; deleting a schedule never loses progress.

---

## 4. SRS engine rules (v1 defaults — all tunable per user/schedule)

- **Mastery ladder (⚠️ renshuu's exact values are login‑gated; these approximate the described behavior):** L1: 1d · L2: 2d · L3: 4d · L4: 9d · L5: 20d · L6: 45d · L7: 90d · L8: 150d · L9: 240d (≈8 months)
- **Correct at due time:** level +1. **Incorrect:** level −2 (configurable penalty), re‑asked within the same quiz until correct
- **Anti‑clumping:** ideal due date ±15% bracket → drop into the least‑loaded day
- **Queue order:** lowest mastery first, then oldest due
- **New terms:** introduced with a **lesson card shown before their first question** (hanzi, traditional, tone‑colored pinyin, meanings; stroke diagram and audio join later) — renshuu parity confirmed by user review 2026‑12‑09. Governed by pace presets — Relaxed (3/quiz, 15/day) · Normal (6/quiz, 20/day) · Review‑only (0 new). Reviews skip the card and go straight to the question.
- **Reviews before new terms:** toggle, default on
- **Freeze / holiday days:** freeze = no scheduling during absence (retroactive to freeze date); holiday days are pre‑declared no‑review days. Auto‑freeze & backlog‑scatter are P1.

---

## 5. Study vectors (v1)

| Schedule | Vectors shipped on |
|---|---|
| Words | hanzi→pinyin **(MC by default — 4 pinyin options; typed pinyin = opt‑in "tougher mode" with per‑syllable diff feedback)** · hanzi→meaning (MC) · meaning→hanzi (MC) · (optional pinyin→hanzi) — audio vectors (audio→meaning, audio→hanzi) join at P1 with audio |
| Hanzi | meaning · reading · component→character |
| Pinyin & tones | hanzi→tone marks · typed‑tone drills — audio→tone number & tone‑pair discrimination (listening) join at P1 with audio |

Tone grading accepts tone marks (`má`) or numbers (`ma2`); sandhi rules applied for display (3‑3, 一/不) but v1 quizzes target citation tones.

---

## 6. Quiz UX & input modes

- Hide‑answers‑first option (recall before recognition) — default on
- Multiple choice · typed pinyin · IME hanzi typing (v1)
- **Handwriting input (decided — spike plan):** integrate **Hanzi Writer** (open‑source stroke‑order data + quiz engine) behind a feature flag from M1; keep/drop checkpoint at the M4 beta gate
- **Handwriting on web — implementation sketch** (verified against current Hanzi Writer docs):
  - `HanziWriter.create(el, char, { charDataLoader, showOutline: true })` renders the target character in an SVG box; pointer input (mouse, pen, touch) is captured automatically — no OCR and no recognition model needed, since the quiz already knows the target character
  - `writer.quiz({ leniency, showHintAfterMisses, markStrokeCorrectAfterMisses, onMistake, onCorrectStroke, onComplete({ character, totalMistakes }) })` runs the stroke‑graded quiz; each drawn stroke is matched against the character's stroke medians
  - Grading → mastery: `totalMistakes === 0` ⇒ correct (mastery +1); over a mistake threshold ⇒ incorrect (mastery −2, re‑asked at quiz end) — same rules as every other vector. `leniency` (default 1, lower = stricter) is renshuu's adjustable "grading strictness"; `showHintAfterMisses` (default 3) is the beginner "drawing guide"; `acceptBackwardsStrokes` and `quizStartStrokeNum` cover edge cases
  - Stroke data: Make Me Hanzi JSON (stroke paths + medians, ~2–4 KB per character), bundled for our ~1,200 v1 characters and lazy‑loaded via `charDataLoader` from our CDN; Hanzi Writer supports both simplified and traditional scripts (verify traditional coverage at build time)
  - Question formats: meaning→write the hanzi · pinyin→write · complete‑the‑word (write the missing hanzi in a vocab word — renshuu's "Complete the Vocab" analog); the answer panel reuses the same instance for stroke‑order replay via `animateCharacter()`
  - Fallbacks: no stroke data for a character → question auto‑substitutes the typed vector; flag off → typed/IME only
  - M4 gate metrics: writing‑question completion rate, time per question vs typed, abandon rate — keep if roughly at parity with typed answers
- **No audio in v1** (decided): answer panels reserve the audio slot; all audio vectors arrive at P1 once sourcing is picked (TTS vs licensed vs community — that choice also sets the AI‑stance precedent). Audio speed control stays P2.
- Segmenter (jieba‑style, open source) required from M3 for: sentence display, analyzer groundwork, and word‑boundary handling in search

---

## 7. Content pipeline & licensing (P0)

| Asset | Source (open license — verify at build time) | v1 volume |
|---|---|---|
| Word list + definitions + pinyin | CC‑CEDICT, filtered & tagged against official HSK 3.0 lists | HSK 1–3 ≈ 2,245 words |
| Hanzi + stroke order + components | Make Me Hanzi (graphics + medians, open) via Hanzi Writer | ~1,200 characters covering HSK 1–3 |
| Tone / sandhi data | Derived from pinyin by rule | all v1 content |
| Audio | **HSK 1 words live (2026‑12‑11)** — dual house voices (`lianxi-slow` ♀ / `lianxi-m-pod` ♂, parity split), local Breeze TTS 2; full vectors + sourcing verdict at P1 | ✅ generated · §7 |
| Traditional mappings | per‑term variant mapping table (UNIHAN‑derived) | all v1 content |

**Audio (decided 2026‑12‑09):** v1 ships without audio, so all audio vectors and listening drills move to P1. The sourcing choice gets decided at P1 planning. ✅ Stance recorded: **AI‑ambivalent**, so TTS is brand‑acceptable; current leaning is **Breeze TTS 2** (BreezeBlue) — open‑weight, EN/ZH‑bilingual with one model, ranked #1 among open‑weight TTS on Artificial Analysis. License posture (2026‑12‑09): the non‑commercial weights license is **fine for the local beta MVP** — self‑hosting during local development is compliant use; it only binds at commercial/public launch. Before that point, either batch‑generate all HSK 1–3 words once through BreezeBlue's paid API and cache the files on our CDN (generation is a one‑time job, not runtime), or swap engines. Still validate Mandarin quality at P1 before committing. ✅ **MVP spike (2026‑12‑09):** a few dozen sample words will be generated on the dev's local Mac Breeze repo (local/self‑hosted = license‑compliant) — word list, file conventions, and evaluation criteria in `docs/audio-spike-plan.md`; playback lands behind `FF_AUDIO_SPIKE`. Results feed the P1 sourcing decision. ✅ **Arc executed (2026‑12‑11):** **two house voices designed, auditioned and locked** — female `lianxi-slow` (slow teaching register) and male `lianxi-m-pod` (podcast register, for ear-fatigue variety), deployed as a **parity split: odd word ids female, even male** (stable per word, alternating across the study stream; both‑voices‑per‑word stays open later). `npm run audio:generate` batches words into `public/audio/l{level}/{id}.mp3` + a root manifest; **the HSK 1 batch is regenerated in both voices (505 words)**, the Tingting placeholders are deleted, and speaker buttons serve the real audio in study rounds and term sheets. Voice assets are frozen and archived with a restore protocol (`scripts/audio-voices/` — the voice is a file, not a prompt; `docs/audio-spike-plan.md` §6–§8). The Breeze‑vs‑alternatives verdict waits on the triage pass over the real batch.

---

## 8. Architecture recommendation (reversible)

- **TypeScript monorepo:** Next.js (App Router, SSR for skill‑adaptive rendering) · Postgres (+ Drizzle/Prisma) with indexes on `mastery_states(due_date, user_id)` · session auth (Auth.js) · Tailwind
- Skill‑adaptive rendering = server component that walks text, checks per‑character mastery, emits pinyin annotations only where needed
- Deploy: Vercel + managed Postgres (Neon/Supabase); audio on R2/S3 CDN
- PWA‑ready (installable) so P3 native apps inherit the UI patterns

**Offline study (phase 2 — server‑authoritative sync):**
- The dashboard prefetches one full device‑local queue snapshot per non‑frozen schedule into IndexedDB (including the server's `correctOptionId`, which stays on the device).
- Offline rounds grade **MC only** locally for display (`nextMastery`); due dates are display‑only and are recomputed on sync. Every answer/finish is queued in a local outbox.
- On reconnect (or dashboard load) `POST /api/quiz/sync` replays the outbox through the normal answer/finish handlers; the server recomputes mastery due dates, XP and dailies. Replayed events are no‑ops thanks to the snapshot's answered flags.
- Not available offline: XP/dailies, typed/write grading, non‑MC questions. Progress is **single‑device** — snapshots live in that browser's IndexedDB and do not roam.

## 9. Milestones (each ends demo‑able; acceptance = checklist rows ticked)

| # | Deliverable | Acceptance |
|---|---|---|
| M1 ✅ (2026‑12‑09) | Walking skeleton: auth, dictionary import (HSK1 + hanzi), one schedule, quiz loop writing mastery | A learner can study HSK1 words with correct mastery transitions (B rows: levels/penalties/scheduler) |
| M2 ✅ (2026‑12‑10) | Onboarding + bulk mark‑known + dashboard + XP/dailies + heatmap | All §3 A rows + K P0 rows |
| M3 ✅ (2026‑12‑10) | Search + term pages + popups + segmenter + tone vectors + traditional toggle | G P0 rows + C/D P0 rows |
| M4 | HSK 2–3 content + handwriting keep/drop gate + freeze/holiday + hardening → private beta | Full P0 row set green; §7 ⚠️ items either verified or explicitly defaulted |
| P1 content-depth + EXCEED arc ✅ (2026‑12‑10/11) | Stats page · pile settings · StudyPad · worksheets · text analyzer · sentences schedule + alignment · placement probe · holiday/rewind · dark mode · offline study phases 1–2 · HSK 1–9 expansion | Shipped and live-checked; the P1 surface exceeds the original P0 scope |

**Handwriting gate RESOLVED (2026‑12‑11):** dropped as a graded metric (the `write` vector is removed from schedules while `FF_HANDWRITING=0`); retained as a supplementary practice pad on character sheets — ungraded and self-directed. Renshuu parity note: renshuu's writing practice (Quick Draw) is likewise a standalone game, not a schedule vector.

### Shipped beyond plan (EXCEED)

- **PWA shell + offline study** — installable shell, offline fallback, and server-authoritative offline sync (phases 1–2). Deliberate divergence: renshuu is online-only.
- **Account rollback** — “rewind” up to 10 days, shifting missed reviews forward while preserving spacing; matches renshuu’s shipped backlog answer.
- **Dark mode** — first-class theme in our UI, where renshuu keeps it buried under Settings.
- **Content depth** — dictionary expanded to the full HSK 3.0 standard (HSK 1–9, 10,945 imported words) ahead of the P1 content-size plan.
- **Definitions override pass (2026-12-14):** 329 L1–3 words' CC-CEDICT-isms replaced with hand-written learner definitions via scripts/definition-overrides.ts (import-applied); L4–9's similar class awaits a later pass.

## 10. Decisions & divergences (recorded 2026‑12‑09)

1. **Audio:** v1 ships without audio; P1 leaning is **Breeze TTS 2** — self‑hosting is license‑fine for the local beta MVP; resolve commercial use (BreezeBlue paid API or engine swap) before any public launch · local Mac spike for a few dozen test words: `docs/audio-spike-plan.md`
2. **Mascot:** original creature via designer commission; **identity + name still TBD**; brief: cute, evolvable across 100 levels, original (no panda/dragon clichés), legible as gacha‑coin faces, garden resident, manga protagonist, and tiny avatar sizes
3. **Handwriting:** spike plan confirmed — Hanzi Writer behind a feature flag from M1; keep/drop at the M4 gate
4. **AI stance:** **AI‑ambivalent** — no anti‑AI brand; use AI where it wins on quality‑per‑effort, with human QC on learner‑facing content
5. **Confirmed:** Discord for community (stays P3) · data‑source plan (CC‑CEDICT / Make Me Hanzi / HSK 3.0) · **no charity tie‑in** (deliberate divergence from renshuu)
