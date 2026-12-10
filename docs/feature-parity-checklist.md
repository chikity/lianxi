# 练习 Lianxi — Renshuu Feature‑Parity Checklist (Chinese‑learning edition)

**What we're building:** "Renshuu, but for Chinese" — a gamified, guided, community‑driven Mandarin study app: free‑unlimited core, no ads, optional Pro.

**Parity target:** renshuu.org + its iOS/Android apps, as observed in December 2026 (public site, store listings, reviews, founder forum posts — no login‑gated pages were accessible; see §7 for items needing a live‑account verification pass).

**How to use:** work top‑down within a phase. Tick an item only when it is shipped, tested, *and* content‑loaded. Priorities: **P0** MVP → **P4** long tail.
**Legend:** `⚠️` not yet verified against a live renshuu account · `🀄` Chinese‑specific feature with no direct Renshuu equivalent.

---

## 1. Renshuu at a glance (what we're copying)

| Fact | Detail (Dec 2026) |
|---|---|
| Team | Two‑person company: Michael Hominick (マイコー, solo dev) + wife Saki (all art, mascot, much of the audio) |
| History | Website since the early 2000s; mobile apps since 2020 |
| Reach | 4.9★ — 16.1K Google Play reviews, 1M+ downloads; 4.9★ US App Store (1.5K) |
| Platforms | Web + iOS 15+ + Android (≤7.0 dropped); cross‑sync; online required (per 2026 reviews ⚠️) |
| Philosophy | Free version is unlimited, no ads, no paywall timer; **no AI, no machine translation** — all content hand‑made, UI translated by community volunteers |
| Content scale | 15,000+ native audio recordings · 17,000 hand‑picked images · 160,000+ example sentences (with grammar markup) · 12,000+ kanji · 2,000+ staff mnemonics · 800+ grammar expressions · 7,500+ hand‑made grammar quiz questions · 10,000+ user‑made lessons |
| Pricing | Free · Pro $3.49 first month then $6.99/mo · $49.99–59.99/yr · $109.99–129.99 lifetime · gift codes · 5% of Pro sales to charity |

### Renshuu concept → Chinese equivalent (the translation layer)

| Renshuu | Lianxi equivalent |
|---|---|
| Kana schedules (hiragana/katakana) | Pinyin schedules: initials/finals, tone marks, tone pairs |
| Kanji | Hanzi — simplified **and** traditional, switchable |
| Furigana / romaji | Pinyin annotation (density tied to known‑character skill level) |
| On/kun readings | Polyphonic readings (多音字， e.g. 行 xíng/háng) as reading variants |
| JLPT N5–N1 paths | HSK 1–9 (2021 standard) · TOCFL (Taiwan) · YCT (kids) |
| Kanji Kentei paths | Character sets by frequency / school grade (现代汉语常用字表) |
| Pitch accent data + diagrams | Tone data + tone diagrams + sandhi rules (3‑3, 一/不， 儿化) |
| Counters + Counter Punch game | Measure words (量词) — *promote: far more central in Chinese than counters are in Japanese* |
| Textbook paths (Genki, Tobira, Minna…) | HSK Standard Course, Integrated Chinese, NPCR, Boya, Practical Audio‑Visual Chinese (TW) |
| Shiritori (solo cat + multiplayer) | 成语接龙 and pinyin‑final word chains (🀄) |
| Haiku prompts / Word Garden | Couplet (对联) & poetry prompts, sentence‑writing games |
| Hanko Maker | Seal/stamp maker (印章) |
| Kao‑chan mascot + garden + gacha + manga | New mascot (TBD) with same mechanics, Chinese‑themed art |
| Kao Supporters / Kao Club | Supporter program analog |

---

## 2. Core architecture to replicate (Renshuu's five pillars)

These are the load‑bearing design decisions — parity of *feel* lives here more than in any single feature.

1. **One central dictionary.** Every term (word / hanzi / grammar point / sentence) is a global object with per‑user mastery state. Schedules merely *reference* dictionary terms: duplicates across schedules are quizzed once, mastery is retained anywhere you study it, and deleting/merging schedules never loses progress.
2. **Mastery‑level SRS (not ease‑based).** Per term, per study vector: mastery 0–9, where a level ≈ "days until next review". Correct at the scheduled time ⇒ +1 level; incorrect ⇒ configurable penalty. Level 9 ≈ 8‑month interval (≈9 months minimum to reach). Anti‑clumping scheduler: computes an ideal date, then drops the term into the least‑loaded day within a ±10–20% bracket. Weaker items are pushed to the front of the queue.
3. **Schedules per content type** (vocab / hanzi / grammar / sentences), many at once, each with: pace presets (Relaxed/Normal/Review‑only), quiz size, daily study goal (capped or "as much as I can"), new terms per quiz, max new terms per day/week, "reviews before new terms" toggle, freeze + holiday days + rollback.
4. **Study vectors = question directions**, each independently tracked: e.g. hanzi→pinyin, pinyin→hanzi, hanzi→meaning, meaning→hanzi, audio→meaning. Optional "study same term via multiple vectors per day" handling.
5. **Skill‑adaptive rendering.** The UI knows what you know: characters you've learned drop their pinyin; unknown ones get annotated; romaji‑equivalent (full pinyin) available for absolute beginners; "simple definitions" mode; quiz answers hide romaji/pinyin when it would make the question too easy.

---

## 3. Feature‑parity checklist

### A. Onboarding & personalization

- [ ] **P0** Mascot‑guided onboarding: mascot asks how you're learning — exam path (HSK level), textbook (title + current lesson), or self‑study (self‑assessed skill) — then builds starter schedules
- [ ] **P0** Persona picker (Renshuu: "Just starting / Student / In Japan / Not quite sure" → ours: "Just starting / Student / In China / Heritage learner / Not sure")
- [ ] **P0** "Jump in exactly where you belong": bulk mark‑known tool at signup so no wasted time on known material
- [ ] **P1** Re‑run onboarding advisor later ("manage your schedules" recommender)
- [ ] 🀄 **P0** Script & annotation setup: **simplified default ✅ (decided 2026‑12‑09) with traditional toggle**, pinyin display density, zhuyin option (TW learners)

### B. Study engine (SRS + quizzes)

- [ ] **P0** Mastery levels 0–9 per term per vector; correct +1 / incorrect −penalty; base intervals displayed and editable
- [ ] **P0** Anti‑clumping review scheduler + weakest‑first queue prioritization
- [ ] **P0** Quiz flow: option to hide the multiple‑choice answers first (recall before recognition); answer‑info panel (pinyin, tone diagram, audio replay, example sentences, expandable definitions); wrong answers re‑asked until correct at quiz end
- [ ] **P0** Answer input: multiple choice, typed (IME hanzi / typed pinyin), handwriting (mouse/touch, stroke‑graded)
- [ ] **P0** Schedule settings: quiz size · daily study goal (cap or unlimited) · new terms per quiz · max new/day/week · prioritize‑reviews checkbox · learning‑pace presets (Relaxed/Normal/Review‑only) · cross‑schedule "mix in review terms" slider
- [ ] **P0** Question‑density style: "slow and thorough" vs "quick and simple" per schedule
- [ ] **P1** Focused review (cram any selection; explicitly does **not** change mastery)
- [ ] **P1** Mastery Tinker view: bulk‑set "A bit / Well / Very well" (→ levels 2–3 / 6 / 9), "Don't study" removal; re‑adding keeps mastery
- [ ] **P1** Schedule freeze, holiday days (no reviews scheduled), review rollback; auto‑freeze ⚠️ (planned in Renshuu — check if shipped)
- [ ] **P1** Backlog "balance" tool: scatter an overloaded review pile across N days ⚠️ (planned in Renshuu)
- [ ] **P1** Vector management UI: enable/disable per vector; writing enabled only above a mastery threshold; multi‑vector‑per‑day toggle
- [ ] **P1** Fixed lesson‑by‑lesson path schedules (textbook chapters) with the ability to bolt on extra terms
- [ ] **P2** Experimental‑features settings category; searchable settings panel
- [ ] **P2** Audio speed control (slow‑down) for all recorded audio
- [ ] 🀄 **P0** Tone‑aware answer grading: typed pinyin with tone marks or numbers (1‑4, 5/neutral)
- [ ] 🀄 **P1** Chinese word segmenter underpinning quiz parsing, analyzer, and search (Chinese has no spaces — this is infrastructure, not a feature)

### C. Vocabulary content

- [ ] **P0** Core word dictionary: hanzi + traditional variant + pinyin (tone‑marked) + English + HSK 3.0 tags + part of speech. Content target: renshuu's baseline is 15,000+ audio / 17,000 images / 160,000 example sentences; ours should launch with the full HSK 1–9 wordlist (≈11,000 words) and grow
- [ ] **P1** Native‑recorded audio per word — ✅ decided 2026‑12‑09: v1 ships without audio; sourcing picked at P1
- [ ] **P1** Example sentences per word: hanzi + pinyin + translation + audio; grammar‑markup links (each sentence tagged with its grammar points)
- [ ] **P1** Tone data per word + tone diagram in answer panels (renshuu's pitch‑accent analog)
- [ ] **P1** Simple‑definitions mode for beginners
- [ ] **P1** Related words, synonyms, nuance distinctions; "words containing this character" cross‑links
- [ ] **P1** Hand‑picked images per word (renshuu: 17,000)
- [ ] **P0** Vocab vectors: hanzi→pinyin · pinyin→hanzi · hanzi→meaning · meaning→hanzi — audio→meaning / audio→hanzi join at P1 (no audio in v1 ✅ 2026‑12‑09)
- [ ] **P2** (Pro) sentence‑context questions: word quizzed inside a sentence where it's highlighted
- [ ] 🀄 **P0** Tone vectors: hanzi→tone marks · typed‑tone drills — audio→tone number & tone‑pair discrimination join at P1 with audio ✅ 2026‑12‑09
- [ ] 🀄 **P1** Sandhi drills: 3rd‑tone sandhi, 一/不 tone changes, 儿化 erhua

### D. Characters (hanzi)

- [ ] **P0** Hanzi dictionary: pinyin readings (with rare‑reading toggle), meanings, stroke count, radicals/components, frequency rank, HSK/grade level, simplified ⇄ traditional mapping
- [ ] **P0** Stroke order: animated diagrams + step‑by‑step drawing guides in lessons
- [ ] **P1** Staff mnemonics (renshuu: 2,000+) + user mnemonics (user's own shown first)
- [ ] **P1** Character vectors: meaning · reading(s) · stroke count/order · radical · component→character · complete‑the‑word (fill the hanzi in a vocab word)
- [ ] **P1** Filter‑by‑parts / radical browser (renshuu kanji "filter by parts")
- [ ] **P2** (Pro) handwriting vector: write the character from memory, stroke‑graded
- [ ] 🀄 **P0** Launch scope ≈3,500 common characters (renshuu lists 12,000+ kanji; a kentei‑style deep tail of rare characters can come later)
- [ ] 🀄 **P1** Polyphonic characters (多音字) modeled as separate reading variants so each gets its own mastery
- [ ] 🀄 **P1** Character decomposition tree (components → meaning contribution)

### E. Grammar

- [ ] **P1** Grammar library: 600–900 Chinese grammar points (HSK1–6 + high‑frequency usage), each with native‑written model sentences, construction diagrams, and audio (renshuu: 800+ expressions)
- [ ] **P1** Hand‑made quiz question bank (renshuu: 7,500+, free tier reported capped ~3,000 vs 11,000 Pro ⚠️)
- [ ] **P1** Question modes: multiple choice · jumble (scramble words into the right order — a *perfect* fit for Chinese word order) · fill‑in‑the‑blank (Pro in renshuu) · HSK‑test‑style format questions
- [ ] **P1** Grammar dictionary with HSK‑level filters; grammar points cross‑linked from every example sentence (renshuu's grammar markup covers 150,000+ sentences)
- [ ] **P2** Curated written lessons per point (usage notes, nuances, comparisons)
- [ ] 🀄 **P1** Must‑cover sets: 了 · 把/被 · complement system (resultative/directional/potential) · measure‑word structures · word order · 的/得/地 · comparing 像/如/好像‑type near‑synonyms

### F. Sentences & reading

- [ ] **P1** Sentence bank by theme + difficulty, with audio (scale target: renshuu 160,000+)
- [ ] **P1** Sentence schedules + sentence questions (translation check, BLANK fill‑in — Pro in renshuu)
- [ ] **P1** User sentence notes; save your own sentences; link sentences to words and schedules
- [ ] **P2** Unlockable mascot manga pages (renshuu's reading candy) — Chinese‑themed comic
- [ ] 🀄 **P2** Annotated graded‑reading mode (longer texts with tap‑word popups) — natural extension of the skill‑adaptive renderer

### G. Dictionaries, lookup & tools

- [ ] **P0** Word lookup: search by hanzi, English, or pinyin (tone‑insensitive fuzzy matching, e.g. "zhongguo" → 中国)
- [ ] **P0** Hanzi lookup: by radical/component, by stroke count range, paste‑text, handwriting input
- [ ] **P1** Grammar search (matches inflected/variant forms) + sentence lookup (EN/中文 filters, prioritize‑with‑audio toggle)
- [ ] **P0** Hover/tap popups on **every** term anywhere in the app: mastery display · add to schedule/list · block from quizzes · adjust mastery · save to StudyPad
- [ ] **P1** StudyPad: scratchpad to collect words/sentences → one‑click build list or schedule
- [ ] **P1** Text Analyzer: paste Chinese text → segmented words with per‑word mastery + HSK distribution, hanzi stats, grammar points found, readability; free 25k chars / Pro 500k; export to list/schedule (Pro); spot‑correction of segmentation
- [ ] **P2** Worksheets: printable, customizable writing practice sheets (per‑character grid + essay paper)
- [ ] **P2** Index tools: bulk "already know" marking (renshuu's Kanji/Japanese Index), advanced search by mastery level
- [ ] **P2** Blocklist ("never quiz this term") honored across all schedules
- [ ] 🀄 **P0** Simplified⇄traditional display converter at the rendering layer

### H. Custom & community content

- [ ] **P2** Community lists: create/share term lists for all four content types; searchable public library (renshuu: 10,000+ user lessons); "schedule all" or pick lists
- [ ] **P2** List builder from: dictionary searches · StudyPad · Text Analyzer export · imported CSV
- [ ] **P2** User mnemonics and usage notes on words/hanzi/grammar/sentences, shown alongside staff content
- [ ] **P2** Lesson Centre: curated staff course (pinyin basics → hanzi basics → HSK1–4 grammar) with video lessons
- [ ] **P3** Volunteer UI‑translation framework (renshuu ships community‑translated UI, e.g. Spanish)

### I. Curricula & learning paths

- [ ] **P0** HSK 1–9 (2021 standard) schedules for words, hanzi, grammar — the JLPT‑path analog (≈500 words at HSK1 growing to ≈11,000 through HSK9; ≈300 → ≈3,000 characters ⚠️ verify official counts)
- [ ] **P1** Textbook schedules per chapter: HSK Standard Course · Integrated Chinese · New Practical Chinese Reader · Boya · Practical Audio‑Visual (TW); more by demand
- [ ] **P1** Core frequency schedules + thematic lists (food, work, travel…) — Renshuu has both staff‑ and user‑made
- [ ] **P1** YCT (kids) and TOCFL (Taiwan) paths
- [ ] **P2** Character sets by frequency / school grade (the Kanji Kentei analog)
- [ ] **P2** "Just want to learn" self‑study paths with no exam anchoring

### J. Games (renshuu "Dojo"/adventure mode)

- [ ] **P2** **Quick Draw analog**: write hanzi from memory to fight mascot‑vs‑monster battles; adjustable time limit, grading strictness, drawing guides; (Pro: more characters + endless/island mode)
- [ ] **P2** **Counter Punch analog → 量词 Punch**: pick the right measure word by counting on‑screen objects; ~20 levels free, more + Endless for Pro
- [ ] **P2** Crosswords: pinyin/hanzi crossword puzzles; free puzzle set + custom puzzles generated from your schedules (Pro)
- [ ] **P2** Seal maker (印章 analog of Hanko Maker): calligraphy‑style stamps from your words
- [ ] 🀄 **P2** Word‑chain game: solo vs mascot + multiplayer; use 成语接龙 and pinyin‑final chains (direct shiritori analog)
- [ ] **P2** Community writing games: **Word Garden** (write sentences from given "seed" words) · **Question Corner** (rotating prompt questions) · poetry prompts (对联/haiku‑analog)
- [ ] **P3** Homepage "try a short battle" interactive demo
- [ ] **P3** Every game layer individually disable‑able (Renshuu promise: "everything can be adjusted or turned off")

### K. Gamification & motivation

- [ ] **P0** XP + account levels (earned from schedules, dailies, site activity); level shown on profile/forum posts
- [ ] **P0** Daily challenges ("answer 10 correctly", "study grammar", filtered to your settings)
- [ ] **P1** Study heatmap + core stats (see M)
- [ ] **P2** Mascot evolution: levels 1→100 with visual evolution; (Pro) prestige "paths" after 100
- [ ] **P2** Garden: daily/weekly/permanent quests → currency → decorations (statues, backgrounds, plants that grow with your skill levels)
- [ ] **P2** Coin gacha: earn coins per completed quiz (accuracy‑weighted) → gachapon machine collectible coins with mascot art
- [ ] **P2** Achievement stamps (renshuu's hanko‑stamp collection)
- [ ] **P2** Unlockable mascot manga pages
- [ ] ⚠️ **P2** Streak mechanics: renshuu appears to rely on heatmap + dailies rather than a Duolingo‑style streak — verify, then decide whether to add one (deliberate divergence if we do)
- [ ] **P3** (Pro/cosmetic) alternate fonts, backdrops, custom styles (renshuu even ran a user CSS contest)

### L. Community

- [ ] **P2** Forums: threaded discussion with furigana‑analog rendering (skill‑adaptive pinyin); per‑term discussion threads on every word/hanzi/grammar point/sentence; announcements + feature‑request + bug subforums
- [ ] **P2** Community usage notes (renshuu's killer nuance layer — e.g. textbook vs. real‑speech contractions)
- [ ] **P2** Weekly community events calendar (word games, writing prompts)
- [ ] **P3** Chat/voice community (renshuu runs Discord): beginner game nights · 中文会话 conversation hours · reading circles (beginner/intermediate) · karaoke · live grammar lessons · listening practice · board games · monthly discussions; level roles synced from account; participation‑based club roles; a bot with `/link` account linking, level roles, event pings
- [ ] **P3** Contests: annual mascot‑coin drawing contest (winners get Pro months; art ships into the free gacha), CSS/style contest, care packages mailed from China
- [ ] **P3** Safety: DM controls (renshuu removed DMs in 2024), moderation team, in‑app error‑report button
- [ ] ⚠️ **P3** Platform choice for a Chinese‑learning audience — Discord is blocked in mainland China; see §5 decision 3

### M. Stats & tracking

- [ ] **P1** Dashboard per schedule: terms due today, progress, mastery distribution graph + average, "overall" lowest‑mastery view across vectors
- [ ] **P1** Review forecast (terms due next N days per schedule — used to make pace decisions)
- [ ] **P1** Study heatmap; per‑term answer history; accuracy stats
- [ ] **P3** (Pro) extended graphs

### N. Platform & UX

- [ ] **P0** Responsive web app, keyboard‑friendly (typed answers, keyboard navigation)
- [ ] **P0** Skill‑adaptive rendering engine (pinyin shown only for unknown hanzi, etc.)
- [ ] **P0** Settings: global + per‑schedule, with search; experimental category
- [ ] **P0** In‑app searchable help ("?" panel) + Pro guide page that toggles features on
- [ ] **P3** iOS app (iOS 15+ baseline) + Android (8+), full parity, cross‑sync, swipe navigation
- [ ] ⚠️ **P3** Online‑only like renshuu, or local‑first? renshuu requires a connection (2026 reviews); going local‑first would be a competitive edge but is a big architectural commitment — decide at P0 architecture time
- [ ] **P2** Themes/dark mode/cosmetic styles
- [ ] 🀄 **P0** IME‑friendly typing for hanzi answers; pinyin‑typing mode with tone input

### O. Monetization & business model

- [ ] **P3** Free tier: unlimited core study, no ads, no timer — ever (this *is* the renshuu brand; don't compromise it)
- [ ] **P3** Pro: monthly (first month discounted) / annual / lifetime / gift codes / frequent sales
- [ ] **P3** Pro perks (match renshuu's set): listening + writing + tone vectors · sentence‑context vocab questions · BLANK grammar/sentence questions · bigger grammar question bank · more hanzi reading‑question styles (renshuu: 3 free vs 12 Pro) · fonts/themes · extended stats graphs · Text Analyzer export + 500k chars · endless game modes · unlimited multiplayer rounds · all crosswords · mascot prestige paths · backdrops
- [ ] **P3** Policy: free features never move behind the paywall; Pro never gets *content*, only options
- [ ] ~~**P4** 5% of Pro sales to charity~~ — ✗ **Diverged (2026‑12‑09): no charity program.**
- [ ] **P4** Supporter program (Kao Supporters analog): $5+/mo · supporter points (1 point = 1 day of Pro, giftable to community contributors) · optional username label · annual physical card from the team

### P. Support & operations (renshuu's secret sauce)

- [ ] **P4** Public monthly changelogs + a periodically updated "state of development" post
- [ ] **P4** Feature‑request and bug forums, triaged publicly
- [ ] **P4** Founder‑answers‑personally support ethos (renshuu: "we're two people and don't use chat bots")
- [ ] **P4** Content pipeline: artist commissions for art; audio/content may be **AI‑assisted** per the AI‑ambivalent stance (§5.1) — TTS audio (§5.5), LLM‑assisted material candidates later — with human QC on anything learner‑facing

---

## 4. Chinese‑specific additions (beyond parity) 🀄

Features Chinese needs that Japanese renshuu never had to solve:

1. **Tones as a first‑class study dimension** — tone ID questions, tone‑pair discrimination, sandhi drills, erhua; tone diagrams wherever audio appears. (Chinese's answer to renshuu's pitch‑accent work, but *much* more load‑bearing.)
2. **Simplified + traditional as parallel content**, not separate apps: per‑term mapping, display toggle, variant notes. Renshuu's customization ethos says make this a setting, not a fork.
3. **Measure words (量词) promoted to P1** — in renshuu, counters are a side quest (one game, one dictionary field); in Chinese they're core grammar. Deserves schedules, vectors, *and* the game.
4. **Segmentation engine** — no spaces in Chinese; the analyzer, sentence markup, and search all need a good tokenizer. Budget it as infrastructure.
5. **Polyphonic characters (多音字)** as distinct reading variants per character.
6. **成语接龙** and idiom schedules — the culturally native shiritori.
7. **Stroke‑order writing earlier** — handwriting recognition and worksheets are more central for Chinese than kanji‑writing is for Japanese.
8. **Regional flags on content**: Mainland vs Taiwan usage/vocab (出租车 vs 計程車)， pinyin vs zhuyin.
9. **HSK mock‑format questions** (renshuu's JLPT‑test‑style analog).

---

## 5. Divergence policy + decision points

**Divergence policy (2026‑12‑10, user directive):** parity is the floor, not the ceiling. Where renshuu's architecture limits them and ours doesn't, we EXCEED rather than copy. First directive: **offline / local‑first** — renshuu calls it "effectively impossible" by design; our pure, client‑compilable SRS engine makes it achievable. Arc: PWA shell → offline study (IndexedDB queue snapshots + client‑side grading) → reconnect sync (answer‑event replay). renshuu's online‑only becomes our competitive edge. (need your call before/at P0)

1. **AI stance.** Renshuu is proudly no‑AI: no machine translation, human‑recorded audio, community‑volunteered translations, "we don't use chat bots." Options: (a) copy the no‑AI brand (trust + community moat, high content cost), (b) hybrid — hand‑made core, clearly‑labeled AI extras (an LLM chat partner would be a *genuine edge* over renshuu but breaks parity‑of‑spirit), (c) AI‑first. This shapes budget and brand. ✅ **Decided (2026‑12‑09): AI‑ambivalent.** No anti‑AI brand stance — use AI wherever it wins on quality‑per‑effort (first up: TTS audio, decision 5; LLM‑assisted content and chat remain candidates later), with human QC on anything learner‑facing.
2. **Variant & audience.** ✅ **Decided (2026‑12‑09):** both scripts with simplified as the default and traditional as a toggle; audience is international English‑speaking learners; Cantonese is out of scope for now (revisit later). This cascades into content, audio, curricula (HSK primary, TOCFL later), and onboarding.
3. **Community platform & distribution.** Discord (renshuu's home, but blocked in mainland) vs in‑app forums only vs Telegram/WeChat. Related: if mainland distribution matters, App Store China + ICP licensing is a project of its own. ✅ **Decided (2026‑12‑09):** Discord is good enough — no mainland‑specific platform work; community stays at P3.
4. **Mascot identity.** Kao‑chan carries renshuu's brand (evolution, garden, gacha, manga, Discord bot). We need our own character + name + art pipeline from day one of P2. ✅ **Approach (2026‑12‑09):** an original creature designed to brief (deliberately not panda/dragon). **Identity + name: TBD**; placeholder art until the commission lands.
5. **Audio sourcing.** Human‑recorded (renshuu way; ≈10k+ words of studio work) vs licensed corpus vs TTS (cheap, breaks the no‑AI brand). ✅ **Decided (2026‑12‑09):** v1 ships without audio at all; this choice moves to P1 planning. Leaning at P1 (TBD): **Breeze TTS 2** — open‑weight, EN/ZH‑bilingual, top of the open‑weight TTS leaderboards. License posture (2026‑12‑09): the non‑commercial weights license is **fine for the local beta MVP** (self‑hosting locally is compliant use); resolve commercial use — BreezeBlue's paid API or an engine swap — before any commercial/public launch. Validate Mandarin quality at P1 before committing. MVP testing (2026‑12‑09): a few dozen words to be generated locally via the dev's Mac Breeze repo — see `docs/audio-spike-plan.md`.
6. **Content licensing & data sources.** CC‑CEDICT (words), Make Me Hanzi / Hanzi Writer data (strokes), HSK 3.0 official lists, TOCFL lists, open sentence corpora; audit licenses at P0. ✅ Confirmed (2026‑12‑09).

---

## 6. Suggested build phases

✅ **Decided (2026‑12‑09): v1 = the P0 Web MVP row** (first row below), specced in `docs/p0-mvp-spec.md`.

| Phase | Scope (from the checklist above) | Exit criteria |
|---|---|---|
| **P0 — MVP (web)** | A onboarding · B engine core · C HSK1–3 words (no audio in v1 ✅) · D top ~1,200 hanzi w/ stroke order · G word/hanzi lookup + popups + segmenter · I HSK schedules · K XP/dailies · N web app + pinyin‑typing + tone grading | A learner can onboard, study HSK1–3 with mastery SRS across all core vectors, and see progress |
| **P1 — Core parity** | E grammar library + jumble/BLANK · F sentence bank + schedules · C/D full vectors, tone data, images · G StudyPad, analyzer (basic), worksheets, index tools, blocklist · M stats + forecast · K garden + gacha · 量词 promotion | renshuu's "everything connects" feel: word⇄hanzi⇄grammar⇄sentence cross‑linking everywhere |
| **P2 — Games & community content** | H community lists + Lesson Centre · J games (Quick Draw, 量词 Punch, chains, crosswords, seal maker) · K full gamification (mascot evolution, manga, achievements) · L forums, usage notes, events · I full textbook paths · F manga pages | A daily habit loop that isn't just reviews |
| **P3 — Apps & money** | N iOS + Android apps · O Pro launch with the full perk list · J pro game modes · L voice community, contests · M pro graphs | renshuu‑comparable store presence and revenue |
| **P4 — Long tail & scale** | P supporters program, charity, ops ethos · H volunteer translations + video lessons · content scale‑up to renshuu baselines (160k sentences, 12k+ characters, 800+ grammar) · auto‑freeze/balance polish | Sustained renshuu‑grade content velocity |

---

## 7. renshuu verification — CLOSED (2026‑12‑10: public forums + a live-account pass; live observations win)

**Live-account findings (authoritative):**

1. **Streak/heatmap surface** — no streak UI, no home heatmap. renshuu's visible stats = a **dedicated standalone stats page**: Today / This week / Last week / All time counts (terms, questions, correct%, new) per category (Vocabulary/Grammar/Kanji), extendable (sentences, heatmap as add-ons). Streaks exist but are hidden-by-default opt-in (forum-verified).
2. **Dark mode** — not surfaced in the main UI (though a Jul 2026 changelog lists Settings > Visuals: Light/Dark/System). OUR CALL: light/dark is golden — dark mode stays on our near-term list.
3/4. **Pro shape (confirmed live)**: unlocks listening, sentence-context, pitch, and writing questions; JLPT-style grammar/sentence questions; sentence listening; analyzer 25k→500k chars; extra fonts; mascot evolutions. Free tier = all materials (no content caps). The third-party "3,000/11,000" numbers remain unverified — shape is what matters for parity.
5. **Freeze** = a global account setting (plus per-schedule freeze); auto-freeze/balance never shipped — their backlog answer is rollback + holidays.
6. **Offline** — immediate blank screen + "Could not connect" + mascot art. Online-only confirmed permanent.
7. **Pace: NO presets** (corrects the forum-based record). Each schedule is deeply customizable: rename · quiz size (default **40**) · daily goal ("study as much as I can" checkbox) · new terms/quiz (default 6) · max new per day/week · **order of new terms (list / random / reverse-newest-first)** · **mix-in slider** (none→a lot: terms borrowed from other schedules).
8. **Lessons** — complete N5→N3 (Oct 2025); "covers everything" from the learner's seat through intermediate.

**New parity candidates extracted from the live pass:**
- **Dedicated stats page** — renshuu's visible stats surface; our dashboard slice is the equivalent but a /stats page (category tabs + time windows) is the honest parity item
- **Order-of-new-terms setting** (list / random / reverse) per schedule — we ship list-order only
- **Cross-schedule mix-in slider** (borrowed reviews from other piles) — in our original spec §2, never implemented
- **Quiz size default** — renshuu 40 vs our 10; tuning decision
- **Account-level freeze toggle** (global settings) — we have per-pile only

Still unverified: exact free-tier numeric caps (minor — shape confirmed).

## 8. Research sources (accessed Dec 2026)

- renshuu.org homepage, /discord, /pro (redirects), forums (announcements, mastery/SRS threads, Kao Supporters post, dev‑state post)
- US App Store listing (renshuu - Japanese learning) & Google Play listing
- FruitPunch review (fruitpunch.ai/review/renshuu) — checked prices Dec 2026
- r/LearnJapanese "Appreciation post and Quick Guide to Renshuu" (mirror: lonelyjapan.com) — vectors, mastery, community, Pro list
- japanifiedpete.com getting‑started guide — schedule settings, mastery views, Tinker
- Coto Academy review — games list, tools, garden, community
- Language Finds review — free vs Pro behavior, Text Analyzer limits, community notes
- appbriefs.com / japanesefromjapan.com / my‑senpai.com — pricing cross‑checks, free‑tier limits, online‑only note
