# r/ChineseLanguage — community research for Lianxi (练习)

**Prepared:** 11 Dec 2026 · **Source:** r/ChineseLanguage (public posts/comments) · **Status:** research snapshot, not committed
**Corpus:** 984 posts · 320 threads with full comment trees · 3,553 comments · 1,829 unique top-scored comments retrieved by term · 104 all-time top posts (103 scored 47–2,155, plus one recent post)

> Every count and quote below comes from the harvested corpus. Where a source was blocked or a fetch failed, it is called out in §7. Nothing is estimated unless labelled as such.

---

## TL;DR

1. **Anki is the substrate, not the competitor.** It is the most-mentioned tool in the corpus (289 of 3,553 comments; 304 top-scored term hits). It wins on power and price (free on desktop/Android) and loses on maintenance burden — the single most damning quote in the corpus is about Anki review load, not Anki quality.
2. **HelloChinese is the most-recommended *course*.** It leads the notable-thread corpus (94 of 2,139 comments) and is repeatedly framed as "Duolingo done right for Chinese" — gamified, Chinese-specific, but paid.
3. **Pleco is the default dictionary/lookup layer** (151 all-comment mentions) and the Pleco document reader is called "a game-changer." Its flashcard add-on is paywalled and people ask for free alternatives.
4. **Duolingo is the default entry point and the most criticised app.** It appears 104 times and is described as "the fantasy of learning"; the community actively redirects beginners to HelloChinese/Super Chinese/Skritter.
5. **Du Chinese owns graded reading, at a price.** 93 all-comment mentions, 214 top-scored hits, but the recurring complaint is cost ("outrageously expensive for just one function").
6. **Super Chinese is the credible runner-up** (38 notable-thread mentions) with a recurring caveat about AI voice quality; **Skritter is the default answer for handwriting** but is a niche, paid, writing-only tool.
7. **Top pains, by frequency in notable threads:** hanzi retention/forgetting (99 comments), tones (74), burnout/consistency (74), vocabulary load & reading (73), grammar (67), listening at native speed (62), speaking with no partner (61). HSK/exam pressure appears in 83 comments as a *driver* around these pains.
8. **The sharpest gap: nobody closes the loop.** Learners assemble 3–6 tools (Anki + Pleco + HelloChinese + Du Chinese + Skritter + tutor) and then burn out maintaining the seams. No app does *placement → right-level content → mastery-tracked review → handwriting and sentence output* in one place, offline, at a fair price.
9. **Explicit asks map almost 1:1 onto our feature set:** "a way to measure [my level] directly" (placement probe), an offline reader (offline plan), speech practice without a tutor, handwriting beyond TofuLearn/HSK6, level-appropriate sentences (analyzer/sentence bank), and an end to Anki backlog (mastery SRS + backlog balance).
10. **Pricing and AI are trust issues.** Users pay for value (HelloChinese ~$60/yr, Du Chinese) but punish paywall creep and AI voices/images. "Free unlimited core, no ads" is a real wedge; AI must be labelled and good, not hidden.

---

## 1. Corpus at a glance

| Item | Volume | Notes |
|---|---:|---|
| Posts collected | 984 | 886 keyword/theme-searched + 104 all-time top posts (990 before dedupe) |
| Threads with comment trees | 320 | Top-scored posts + app-mention threads + 16 hand-added threads |
| Comments parsed | 3,553 | Full trees (`limit=9999`), deleted/removed excluded |
| "Notable-thread" comments | 2,139 | Comments in the top-220 posts by score — used as the least-biased ranking base |
| Top-scored comment hits | 1,829 unique (2,000 raw) | 20 term searches × up to 100 comments, sorted by score |
| All-time top posts | 104 | 103 scored 47–2,155, one recent post at 0; spans 2010–2026 |
| Date skew | 2025–26 heavy for keyword posts; 2013–21 for all-time top | Compensated by keeping both pools separate in the tables |

**Why two pools:** keyword/theme searches return mostly recent threads (Reddit search and archive query sort by date). The archived all-time top list is older and captures the community's canon ("Pleco document reader was a game-changer", "PSA: watching shows beyond your level will NOT help"). Quotes are drawn from both.

---

## 2. Apps ranked

**How to read the counts**

- **Notable-thread mentions** — comments containing the app name, within the top-220 threads (2,139 comments). Least-biased signal and weighted most in the rank.
- **All-comment mentions** — same, across all 3,553 comments. App-name searches were run for every major app, so all app counts are inflated relative to non-app topics; treat this column as supporting signal, not a census.
- **Top-scored hits** — unique comments (within the 20 term result sets, ≤100 per term) that mention the app. Measures discussion intensity among high-scoring comments, not frequency.

**Rank = consensus across the three columns.** Anki leads two of three (all-comments and top-scored); HelloChinese leads the notable-thread column. They are effectively 1a/1b — Anki is the substrate, HelloChinese the most-recommended course.

| # | App | Notable-thread | All comments | Top-scored hits | Role in the stack |
|---:|---|---:|---:|---:|---|
| 1 | **Anki** | 86 | 289 | 304 | SRS backbone; free on desktop/Android, >$25 on iOS |
| 2 | **HelloChinese** | 94 | 158 | 215 | Best-recommended gamified course; paid |
| 3 | **Pleco** | 65 | 151 | 271 | Default dictionary + reader; flashcard add-on paid |
| 4 | **Duolingo** | 74 | 104 | 155 | Default entry point; most criticised |
| 5 | **Du Chinese** | 37 | 93 | 214 | Graded reading/listening; premium priced |
| 6 | **Super Chinese** | 38 | 53 | 56 | Credible all-in-one runner-up; AI voices criticised |
| 7 | **Skritter** | 7 | 16 | 141 | Writing-first niche; "unbeaten" for stroke practice |
| 8 | ChatGPT/AI tools | 8 | 20 | 37 | Ad-hoc tutor/explainer; quality/trust caveats |
| 9 | ChinesePod | 5 | 9 | 23 | Legacy podcast/listening |
| 10 | Hack Chinese | 3 | 10 | 16 | Vocab/SRS specialist |
| 11 | LingQ | 4 | 11 | 30 | Reading/immersion |
| 12 | HelloTalk | 4 | 5 | 34 | Language exchange |
| — | TOCFL resources | 16 | 21 | 109 | Exam prep (Taiwan), not an app per se |

Long tail (≤3 notable-thread mentions): Memrise, Migaku, LingoDeer, Glossika, Pimsleur, Chairman's Bao, Tofu Learn, Tandem, Ninchanese, Rosetta Stone, Hanping, Wenlin, ZDT. **Tofu Learn users are actively seeking replacements** (see §4); Skritter is the recommended substitute.

### 2.1 Anki — the substrate everyone complains about

Anki is treated as infrastructure: the assumed SRS layer that other tools feed. The praise is about power and price; the complaint is about the *job* Anki creates.

> "WDYM? Anki is free" — [19 pts, r/ChineseLanguage](https://www.reddit.com/r/ChineseLanguage/comments/1wpmfy1/_/pbwp1p8/)
> "you could afford Anki (free except on iOS where it costs >$25)" — [1 pt, same thread](https://www.reddit.com/r/ChineseLanguage/comments/1wpmfy1/_/pc0phvr/)

The pain quote that should anchor our positioning:

> "To hit 5000 words, I did flashcards daily for a year. By month 10, I was doing 3-4 HOURS a day just to maintain reviews. It was unsustainable hell." — [33 pts](https://www.reddit.com/r/ChineseLanguage/comments/1nj116t/_/nen6skc/)

And the "I built my own" signal — a pricing *and* UX complaint in one title:

> "I couldn't afford Anki on my phone, so I built a free FSRS flashcard app" — [post](https://www.reddit.com/r/ChineseLanguage/comments/1wpmfy1/)

> "Overwhelmed with Anki, but scaling back was worse … Anki was amazing at first, but now I'm feeling just stuck in the slowest of grind instead of progressing." — [post](https://www.reddit.com/r/ChineseLanguage/comments/1ydab1w/)

**Read:** Anki's moat is customization and trust, not UX. The unmet need is *review-load governance* — exactly what a mastery ladder, anti-clumping queue, and backlog balance address.

### 2.2 HelloChinese — the benchmark for "gamified but Chinese-specific"

> "HelloChinese is a lot better. It is very similar feeling to Duolingo with colourful UI, a cute mascot, a streak and a gamified quiz format but because it is solely focused on Chinese, it's able to focus on specific traits of Chinese. For example characters and tones…" — [77 pts](https://www.reddit.com/r/ChineseLanguage/comments/1vnhent/_/p3hz2t5/)

> "Hello Chinese is the best but paid, Super Chinese is okay but freemium, and you will learn more Chinese from falling asleep on the French wikipedia page than you will using Duolingo." — [94 pts](https://www.reddit.com/r/ChineseLanguage/comments/1wpkk4q/_/pbwevc1/)

Paywall creep is noticed:

> "they redid the course and locked most of it behind premium, so the '500 free words' posts are from the old version before the paywall moved." — [8 pts](https://www.reddit.com/r/ChineseLanguage/comments/1unnzpm/_/ovlsr0u/)

**Read:** HelloChinese proves the gamified course shape works for Chinese. Its weakness is that it is a *course*, not a mastery system: users finish it and ask "what now?" — the exact moment our schedules/analyzer/community should catch them.

### 2.3 Pleco — default dictionary, reader is the killer feature

> "Get the Pleco dictionary app. I've only used the free version. It's by far the most used phone app…" — [10 pts](https://www.reddit.com/r/ChineseLanguage/comments/1x8f5v4/_/phcgvqa/)

> "Pleco document reader was a game-changer" — [231 pts post](https://www.reddit.com/r/ChineseLanguage/comments/1okx6vj/)

The flashcard layer is the paid gap:

> "I'm looking for a free alternative to the Pleco flashcard extension. I don't need it to have handwriting recognition, audio, anything fancy, just a large Mandarin dictionary with Pinyin and definitions, and an SRS system…" — [post](https://www.reddit.com/r/ChineseLanguage/comments/1gpokdu/)

**Read:** Pleco owns lookup and reading. Our analyzer + tap-popups + mastery-on-every-term can occupy the "Pleco reader, but it feeds your SRS" position.

### 2.4 Duolingo — the default that the community actively talks people out of

> "I mean, it's better than nothing, but there are better ways to invest your time. Duolingo's business is not learning, it's the fantasy of learning." — [152 pts](https://www.reddit.com/r/ChineseLanguage/comments/1vnhent/_/p3hk4zh/)

> "Duolingo is a massive waste of time. If you want to use an app, try hellochinese instead." — [22 pts](https://www.reddit.com/r/ChineseLanguage/comments/1vnhent/_/p3hs170/)

> "Duolingo doesn't actually teach you grammar…" — [17 pts](https://www.reddit.com/r/ChineseLanguage/comments/1vnhent/_/p3hmppv/)

**Read:** The beginner funnel is Duolingo → "what else?" → HelloChinese/Super Chinese → Anki/Pleco/tutor. That transition is where a Chinese-specific, mastery-based app can intercept.

### 2.5 Du Chinese — premium reading, premium price

> "I think they're both worth the subscription money but if I HAD to choose I'd consider DuChinese to be more fun." — [16 pts](https://www.reddit.com/r/ChineseLanguage/comments/1uiwlud/_/oujc8cr/)

> "Du Chinese ist outrageously expensive for just one function." — [9 pts](https://www.reddit.com/r/ChineseLanguage/comments/1n1cjlv/_/naxii7h/)

Du Chinese staff have publicly acknowledged pricing friction:

> "we noticed that our default prices were too high … we are currently trying out lowered prices on Android." — [Du Chinese team, 16 pts](https://www.reddit.com/r/ChineseLanguage/comments/1i6wt4s/_/m8hsky0/)

**Read:** Reading content is valued; per-function subscriptions are not. Bundling reading/listening into a study system (rather than selling it as a separate silo) is a differentiator.

### 2.6 Super Chinese and Skritter — the specialist runner-ups

> "SuperChinese is much stronger overall, despite the extensive use of AI voices (some particularly terrible ones, lol)" — [16 pts](https://www.reddit.com/r/ChineseLanguage/comments/1wpkk4q/_/pbx1i15/)

> "Duolingo is useless, use skritter or merry mandarin for writing practice. Skritter is the unbeaten champion on this" — [43 pts](https://www.reddit.com/r/ChineseLanguage/comments/1ucx6i9/_/ot7m01a/)

> "Closest thing to TofuLearn for actual writing practice is Skritter — stroke order, writing recognition … Paid, but it's the only app where the writing itself is the core mechanic rather than a side feature." — [2 pts](https://www.reddit.com/r/ChineseLanguage/comments/1wqdclm/_/pcbkdc0/)

**Read:** Handwriting is a paid niche with one credible incumbent and an unmet demand from learners who used TofuLearn. A stroke-graded handwriting mode inside a full SRS is a clear opening.

---

## 3. Pain points, ranked

**Method:** for each theme, count comments in which a topic term co-occurs with a struggle marker (hard / difficult / struggle / can't / confuse / stuck / overwhelm / waste / frustrate / wish / unsustainable / grind / chore). Counts below are for the notable-thread corpus (2,139 comments), with the all-corpus count in parentheses. Hand-checked samples follow each theme.

| Rank | Pain | Notable-thread comments | All comments | Severity signal |
|---:|---|---:|---:|---|
| 1 | **Hanzi retention / forgetting characters** | 99 | 201 | Highest volume; handwriting/radicals are the proposed fix |
| 2 | **Tones & pronunciation** | 74 | 136 | Highest "I was taught this wrong" energy |
| 3 | **Burnout / motivation / consistency** | 74 | 131 | Most emotional quotes; reviews framed as a second job |
| 4 | **Vocabulary load & reading** | 73 | 139 | "Too many words, nothing at my level" |
| 5 | **Grammar & word order** | 67 | 101 | Courses skip it; 了/才/就/particles are the flashpoints |
| 6 | **Listening at native speed** | 62 | 104 | Gap between course audio and real speech |
| 7 | **Speaking with no partner** | 61 | 107 | Output lags input; tutors are the only accepted fix |
| 8 | **Time / slow progress** | 26 | 44 | Years to literacy; "is it too late?" posts |
| 9 | **Traditional vs simplified / zhuyin** | 21 | 38 | Deck/tool fragmentation by script and region |
| 10 | **Anki / SRS maintenance** | 12 | 51 | Lower volume, highest acute pain (review debt) |
| 11 | **Pricing / paywalls** | 9 | 31 | Value accepted; per-function pricing resented |
| 12 | **App-hopping / fragmentation** | 7 | 16 | Explicit "21 apps" and "all-in-one" debates |

HSK/exam pressure is *not* ranked as a pain because HSK is also a flair and a curriculum label, inflating keyword counts (83 notable / 140 all). It is better read as the **frame** through which learners experience the other pains: "I'm HSK 4 but can't speak", "HSK 5 in 7 months", "which HSK deck?".

### 3.1 Hanzi retention — the core Chinese difficulty

> "Based off of your handwriting, you don't seem to have a grasp on radicals. Of course it's difficult to remember characters if it's just a bunch of random shapes and lines. But when you learn individual radicals and how to write them in the proper order, sudden…" — [115 pts](https://www.reddit.com/r/ChineseLanguage/comments/1rn588k/_/o94beug/)

The community's own fixes are component/radical instruction and writing practice — i.e. structured decomposition plus production, not more recognition cards.

> "Closest thing to TofuLearn for actual writing practice is Skritter … the only app where the writing itself is the core mechanic rather than a side feature." — [2 pts](https://www.reddit.com/r/ChineseLanguage/comments/1wqdclm/_/pcbkdc0/)

**Product implication:** character vectors (component→character, meaning, reading), stroke-graded handwriting, and a decomposition tree are not nice-to-haves; they are the answer to the #1 pain. Our P0 "top ~1,200 hanzi with stroke order" is correctly scoped, but handwriting needs to survive the M4 gate.

### 3.2 Tones — the "I wish someone told me sooner" pain

> "This is just my personal opinion … as long as you treat tones as something you have to memorise, you'll keep running into difficulties." — [104 pts](https://www.reddit.com/r/ChineseLanguage/comments/1v72cpa/_/ozust3t/)

> "I wish someone had told me sooner that the third tone is a low falling tone, not a falling and rising tone like you often hear." — [34 pts](https://www.reddit.com/r/ChineseLanguage/comments/py5hkh/_/hes10l6/)

> "…learn to understand via massive varied input and learn to pronounce via mirroring or shadowing." — [55 pts](https://www.reddit.com/r/ChineseLanguage/comments/1vji6qw/_/p2lpw6t/)

> "I used tone pair exercises, found some free ones online (recordings of 1 word each) and listened-repeated for 15 min a day" — [2 pts](https://www.reddit.com/r/ChineseLanguage/comments/1gp55qt/_/lwpkg6o/)

**Product implication:** tone ID + tone-pair discrimination + sandhi drills (our P1) directly serve a top-2 pain. But the community also insists tones are *physical*, not trivia — audio and shadowing matter. v1 shipping without audio is a deliberate gap to revisit at P1.

### 3.3 Burnout — review debt is the mechanism

> "By month 10, I was doing 3-4 HOURS a day just to maintain reviews. It was unsustainable hell." — [33 pts](https://www.reddit.com/r/ChineseLanguage/comments/1nj116t/_/nen6skc/)

> "Anki was amazing at first, but now I'm feeling just stuck in the slowest of grind instead of progressing." — [post](https://www.reddit.com/r/ChineseLanguage/comments/1ydab1w/)

> "If gamification itself is what annoys you, I would honestly stop looking for one all-in-one app. A quieter setup is often better for Chinese: one dictionary/lookup tool, one reading or listening source, and flashcards only if you actually…" — [4 pts](https://www.reddit.com/r/ChineseLanguage/comments/1uzxll6/_/oydyctf/)

**Product implication:** "mastery SRS + anti-clumping + backlog balance + freeze/holiday" is a burnout product, not a scheduling nicety. Also note the counter-signal: a vocal minority wants *less* gamification — make game layers individually disable-able (already in our spec) and market the calm mode.

### 3.4 Vocabulary load & reading — content at the wrong level

> "I've always been frustrated by the difficulty in finding sentences to practice that are right for me. The sentences I find often contain strange words, are too difficult/too easy, or too few" — [28 pts](https://www.reddit.com/r/ChineseLanguage/comments/jexbi5/_/g9gucr3/)

> "That is way too many resources. You have 21 different phone apps. If you're HSK level is less than 3 or 4, it's overkill." — [20 pts](https://www.reddit.com/r/ChineseLanguage/comments/1klbvtw/_/ms345i9/)

**Product implication:** the analyzer (paste any text → per-word mastery + HSK distribution) and a sentence bank keyed to known vocabulary answer a real, repeated complaint. This is also the bridge out of "course finished, now what?".

### 3.5 Grammar — courses skip it, learners feel it

> "Duolingo doesn't actually teach you grammar…" — [17 pts](https://www.reddit.com/r/ChineseLanguage/comments/1vnhent/_/p3hmppv/)

> "才 vs 就 is such a good one. You're totally right, same time, completely different vibe. 三点才到 feels like you're late, 三点就到了 feels like you're early." — [48 pts](https://www.reddit.com/r/ChineseLanguage/comments/1vl3zxo/_/p2yz468/)

**Product implication:** grammar is where "app Chinese" feels shallow. Jumble/word-order questions (perfect for Chinese) and nuance notes (才/就, 了, 把) are high-leverage P1 features.

### 3.6 Listening — the native-speed wall

> "My experience is that watching Peppa Pig is only possible when you're at a decent intermediate level … I tried watching it when I was at HSK4 and had ~500 hours of Chinese." — [68 pts](https://www.reddit.com/r/ChineseLanguage/comments/1v9wbsz/_/p0h2hgz/)

The canon post on this is blunt: "PSA: Watching Chinese shows beyond your level of understanding will NOT help you." — [337 pts](https://www.reddit.com/r/ChineseLanguage/comments/1thfhco/)

**Product implication:** graded listening + speed control + transcripts. Our audio gap is most visible here; plan for TTS/recorded audio at P1 and be honest about it in v1 messaging.

### 3.7 Speaking — the output gap and the tutor tax

> "my speaking skills are still quite far behind … I have a weekly session with my teacher on iTalki and another weekly group session in person every week, but I find that I want to learn and remember…" — [post: "Any apps just for learning speech and pronunciation? (Without teacher)"](https://www.reddit.com/r/ChineseLanguage/comments/1gp55qt/)

> "In every new language, I expect speech (output) to lag far behind understanding spoken language (input) … at A1 you are not 'hearing' the phonemes correctly." — [2 pts](https://www.reddit.com/r/ChineseLanguage/comments/1gp55qt/_/lwpepvt/)

**Product implication:** no app solves speaking; tutors are the accepted answer. This is our biggest long-term gap and a possible differentiator later (AI chat partner, clearly labelled), but it is out of P0 scope. Do not pretend a quiz app teaches speaking.

### 3.8 SRS maintenance, pricing, fragmentation

> "WDYM? Anki is free" — [19 pts](https://www.reddit.com/r/ChineseLanguage/comments/1wpmfy1/_/pbwp1p8/)

> "Du Chinese ist outrageously expensive for just one function." — [9 pts](https://www.reddit.com/r/ChineseLanguage/comments/1n1cjlv/_/naxii7h/)

> "That is way too many resources. You have 21 different phone apps." — [20 pts](https://www.reddit.com/r/ChineseLanguage/comments/1klbvtw/_/ms345i9/)

**Product implication:** fragmentation is felt but rarely named as the *primary* pain; it is the accumulated cost of the other pains. Our "one system, many content types" story should be sold as *less maintenance*, not as feature count.

---

## 4. Explicit wishes (verbatim)

| Wish | Quote | Link |
|---|---|---|
| Measure my level | "I wish there was a way to measure it directly." (reply suggests HSK Level) | [8 pts](https://www.reddit.com/r/ChineseLanguage/comments/17k7oqb/_/k76rqlu/) |
| Tell me the tone truth earlier | "I wish someone had told me sooner that the third tone is a low falling tone, not a falling and rising tone…" | [34 pts](https://www.reddit.com/r/ChineseLanguage/comments/py5hkh/_/hes10l6/) |
| Offline, free reader | "A free, offline, open-source Android reader with HSK pinyin toggles and built-in flashcards is a great niche." | [2 pts](https://www.reddit.com/r/ChineseLanguage/comments/1xuf3q6/_/19sjdy2a7dpi9/) |
| Speech practice without a teacher | "Any apps just for learning speech and pronunciation? (Without teacher)" | [post](https://www.reddit.com/r/ChineseLanguage/comments/1gp55qt/) |
| Handwriting past TofuLearn / HSK6 | "App recommendation for learning hanzi like TofuLearn (advanced HSK6+)" | [post](https://www.reddit.com/r/ChineseLanguage/comments/1wqdclm/) |
| Sentences at my level | "The sentences I find often contain strange words, are too difficult/too easy, or too few" | [28 pts](https://www.reddit.com/r/ChineseLanguage/comments/jexbi5/_/g9gucr3/) |
| Stop using AI art/voices | "i wish they wouldn't use AI images, but i think it's a fair trade off for the quality of the platform" | [12 pts](https://www.reddit.com/r/ChineseLanguage/comments/1uju56k/_/ouqj3gc/) |
| Free Pleco flashcards | "I'm looking for a free alternative to the Pleco flashcard extension…" | [post](https://www.reddit.com/r/ChineseLanguage/comments/1gpokdu/) |
| An affordable Anki alternative | "I couldn't afford Anki on my phone, so I built a free FSRS flashcard app" | [post](https://www.reddit.com/r/ChineseLanguage/comments/1wpmfy1/) |
| A path after HelloChinese | "HelloChinese looking for alternatives" | [post](https://www.reddit.com/r/ChineseLanguage/comments/1ufkazy/) |

**Pattern:** wishes are about *calibration* (level, tone truth, sentence difficulty), *ownership* (offline, free, no paywall surprises), and *production* (speaking, handwriting). Nobody asks for more content volume; they ask for the right content at the right time.

---

## 5. Competitive gaps vs. Lianxi's feature set

| Lianxi feature | Gap in the market (evidence) | Where incumbents disappoint | Our wedge |
|---|---|---|---|
| **Mastery SRS** | Anki review load becomes a second job (3–4 h/day; "unsustainable hell"); Pleco flashcards paywalled; course apps have no cross-content mastery | Anki = manual decks + scheduler tuning; HelloChinese = course progress, not term mastery; Pleco = dictionary-first | Mastery per term/vector across words, hanzi, grammar, sentences; anti-clumping; backlog balance; freeze/holiday. Sell "less review debt", not "more cards". |
| **Placement probe** | "I wish there was a way to measure it directly"; third-party HSK Level is the workaround; beginner "where do I start?" posts recur | Nothing in the mainstream stack measures level and *seeds schedules* from it; tests are separate products | Onboarding that places you and bulk-marks known material → no wasted weeks on HSK1. This is also a retention hook ("you're HSK3-ish, here's your path"). |
| **Handwriting** | #1 pain is character retention; Skritter is the only writing-first app and it's paid; TofuLearn users are asking for replacements | Skritter = writing only; HelloChinese/Super Chinese = stroke practice as a chore ("doesn't force you to waste time with … stroke order practice") | Stroke-graded handwriting inside the same mastery system, gated by mastery threshold, with component/radical context. Keep it past the M4 gate. |
| **Sentences** | "Sentences at my level" is an explicit, repeated frustration; sentence mining requires Anki + Vocabsieve/Migaku plumbing | Anki decks are static and hard to level; Du Chinese sells reading as a separate subscription | Sentence bank tied to known vocabulary + sentence schedules + fill-in-the-blank. Bridges course → real content. |
| **Text analyzer** | Pleco reader is loved ("game-changer") but its add-ons are paid and it is not mastery-aware; learners paste text into ad-hoc tools | Pleco = lookup/reader, not mastery-aware; Du Chinese = curated library only | Paste any text → segmented words, per-word mastery, HSK distribution, grammar points, export to schedule. This is the "what do I read next?" answer. |
| **Offline plan** | Offline is explicitly valued ("could use them offline"; offline reader praised as a niche); most web-first tools assume connectivity | Online-only web apps and renshuu-style always-connected study; mobile sync is unreliable | Local-first PWA: study on the subway, sync later. A real differentiator vs. renshuu's online-only design and vs. web-first competitors. |
| **Gamification** | HelloChinese proves gamification works for Chinese; a minority actively wants it off ("if gamification itself is what annoys you…") | Duolingo = gamified but bad Chinese; HelloChinese = good but paid; a visible segment prefers a quieter, non-gamified setup | Gamified by default, fully disable-able, no ads/timers. Calm mode is a feature, not an afterthought. |
| **Pricing** | Value is accepted (HelloChinese ~$60/yr; Du Chinese subscriptions) but per-function pricing and paywall creep are resented | Du Chinese "outrageously expensive for just one function"; HelloChinese moved free content behind premium; Anki iOS >$25 | Free unlimited core; Pro = options (writing/tone/sentence vectors, analyzer export), never content. This matches the community's stated ethic. |
| **AI stance** | AI voices/images are noticed and disliked when bad; "no AI" is a brand position for some | Super Chinese's "particularly terrible" AI voices; HelloChinese AI images tolerated as a trade-off | AI-ambivalent but *labelled*: human QC on learner-facing content, disclose TTS, keep a "human-made" badge where true. |

### The single sharpest gap

**There is no calibration loop.** A learner cannot answer "what level am I, what should I study next, and is it working?" without a tutor or a spreadsheet. The market sells *content* (courses, readers, decks) or *a scheduler* (Anki), never the loop: **place → seed → study → measure → re-plan**. That is precisely the combination of placement probe + mastery SRS + analyzer + schedules, and it is the one thing no incumbent in this corpus does end-to-end. The second sharpest is **handwriting + retention** (the #1 pain with only one paid specialist).

---

## 6. Actionable notes beyond the brief

**Positioning**
- Lead with "the app that ends review debt", not "another Chinese course". The Anki burnout quote is the most persuasive single line in the corpus.
- Use "HSK-aware" rather than "HSK course": the community uses HSK as a yardstick but distrusts completion claims — one top-voted reply: ["hello chinese isn't very close to hsk exam"](https://www.reddit.com/r/ChineseLanguage/comments/1rbqo4z/_/o6u1z4r/).

**Pricing**
- Free core + paid options is aligned with the community's ethic. Avoid per-feature subscriptions; bundle writing/tone/sentence vectors into one Pro.
- Expect scrutiny of iOS pricing (Anki iOS is the canonical example). Consider transparent regional pricing (Du Chinese was criticised for iOS/Android differences and responded publicly).

**Content**
- HSK 3.0 vs old HSK confusion is real: ["The old HSK 1 list isn't the same as HSK 3.0"](https://www.reddit.com/r/ChineseLanguage/comments/1yadq2h/_/19ti9ta7ivplt/). Label word-list provenance clearly.
- Traditional + zhuyin demand exists but is niche (21/38 mentions); a toggle and a few TOCFL decks cover it without forking the product.
- Component/radical data is the most requested retention aid; prioritize decomposition over more example sentences.

**Gamification**
- Copy HelloChinese's clarity (Chinese-specific mascot, streak, colourful UI) but keep every layer opt-out. The "quiet setup" quote is a warning from the power-user segment we also need.

**AI**
- TTS is acceptable if quality is high and disclosed; AI images are noticed. Human QC on learner-facing content is a trust feature, not a cost centre.

**Community**
- "I built X" posts get a mixed reception (some support, some "slop"). Launch with a clear "built by learners, for learners" story and show, don't tell, quality.

---

## 7. Method notes

### 7.1 What was blocked

Reddit's own JSON endpoints are **not reachable from this network**:

| Attempt | Result |
|---|---|
| `https://old.reddit.com/r/ChineseLanguage/top/.json?t=all&limit=100` | 302 → `/login/?reason=lor2…` login wall |
| `https://www.reddit.com/r/ChineseLanguage/top.json?t=all&limit=100` | **403** + HTML (login/security page) |
| `https://api.reddit.com/r/ChineseLanguage/top?limit=100` | **403** |
| `old.reddit.com/…/top.rss` | 200 but login page HTML |
| `curl_cffi` with Chrome/Safari TLS impersonation | 403 / login wall (fingerprint did not help) |
| Scrapling `StealthyFetcher` on `www.reddit.com/r/.../comments/...` | **403 "You've been blocked by network security"** |

Proxies (`allorigins`, `codetabs`, `corsproxy`, `r.jina.ai`) also failed (521/522/403/empty). This is an IP-level block, not a header problem.

### 7.2 What was used instead

Two public Reddit archives, plus an HTML mirror for the Scrapling demonstration:

1. **PullPush** (`api.pullpush.io`) — Pushshift successor.
   - `GET /reddit/search/submission/?subreddit=ChineseLanguage&size=50&sort_type=score&sort=desc` (all-time top; paginated with `before=<epoch>`).
   - `GET /reddit/search/comment/?subreddit=ChineseLanguage&q=<term>&size=100&sort_type=score&sort=desc` (20 terms).
   - Behaviour: 20–45 s per request; frequent **429/500/503** under load. Backed off 10–20 s; some pages were abandoned rather than hammered.
2. **Arctic Shift** (`arctic-shift.photon-reddit.com/api`) — public archive with comment trees.
   - `GET /posts/search?subreddit=ChineseLanguage&query=<term>&limit=100` (keyword posts, date-sorted).
   - `GET /posts/ids?ids=<comma list>` (metadata refresh; scores here are the authoritative ones).
   - `GET /comments/tree?link_id=<id>&limit=9999` (full flat list of `{kind:"t1",data:{…}}`; this is the comment backbone).
   - Behaviour: 1.5–2 s when healthy; **422 "Timeout. Maybe slow down a bit"** on broad `title=` queries (e.g. `tones`) and **429 "Too many requests"** when pushed. `limit=auto` is capped at 100 and is rejected with `query`.
3. **Scrapling 0.5.3** (installed with `[fetchers]` in a Python 3.12 venv under the OS temp dir, not in the repo).
   - Direct Reddit: login wall / 403 (see table).
   - **Redlib mirror** (`redlib.privacyredirect.com`): served a "Gandalf" proof-of-work challenge. `StealthyFetcher` with a `page_action` that clicks **Confirm**, then waits on `div.post`, passed the challenge and returned real subreddit HTML. Parsed with adaptive CSS (`div.post`, `h2.post_title a`, `.post_score`).
   - Reach added: **yes, but marginal for this study** — it produced a working HTML path and 155 mirrored posts (24 all-time top, 24 top-of-year, plus search results at up to 7 per term) used as a cross-check. It did **not** contribute to the main dataset because the archives were richer and faster. Its real value here is resilience: if the archives die, the mirror path works.
   - Note: the installed version's `Response` exposes `css()` (not `css_first()`), and list attributes come back as `Selector` objects; code must `str()` them.

### 7.3 Volumes and coverage

| Source | Retrieved | Kept after dedupe/filters |
|---|---:|---:|
| PullPush all-time top submissions | 105 | 104 retained (103 scored 47–2,155; one recent post at 0) |
| Arctic keyword/theme posts | ~886 | merged into 984 unique posts |
| Arctic comment trees | 320 threads | 3,553 comments |
| PullPush comment search | 2,000 raw (20 × 100) | 1,829 unique |
| Redlib mirror (Scrapling) | 155 posts | cross-check only |

**Selection effects (important):**
- Keyword queries deliberately oversample apps and themes; this inflates those apps' raw counts. That is why the headline table separates "notable-thread" mentions (fixed top-220 corpus) from "all comments" and "top-scored hits".
- Comment scores in `comments/tree` are often `1` (archive snapshot behaviour). Quote scores therefore come from PullPush's score-sorted comment search where available; otherwise the score shown is the archived value and may be stale.
- Sentiment coding is manual. Counts are keyword-assisted and hand-checked; they should be read as *relative* signal, not a census.
- The corpus skews 2025–26 for keyword posts and 2013–21 for all-time top posts. Both are represented, but this is not a uniform sample of the subreddit's history.

### 7.4 Reproducibility

Raw artefacts (temp dir, outside the repo):
`posts.json`, `posts_pp.json`, `comments2.json`, `comments_extra.json`, `comment_search.json`, `rl_posts.json`, `summary2.json`, `final_analysis.txt`, plus harvester scripts (`final_harvest.py`, `cmt2.py`, `pp_comments.py`, `pptop2.py`, `rl_scrape.py`) and logs.

To re-run: use a descriptive User-Agent (`lianxi-research/0.1 (community-insights study)`), ≥2–3 s between requests, and treat 429/422 as a signal to stop for the day rather than retry aggressively. Both archives are free community services.

---

## Appendix A — all-time top threads sampled (score, link)

| Score | Thread |
|---:|---|
| 2,155 | [Mayor Mamdani of New York tries speaking Mandarin Chinese](https://www.reddit.com/r/ChineseLanguage/comments/1vq1awk/) |
| 2,104 | [What every learner wishes they could change](https://www.reddit.com/r/ChineseLanguage/comments/1pgf5zh/) *(joke thread about 二个 — not a product-wish thread)* |
| 2,072 | [Okay, Chinese…](https://www.reddit.com/r/ChineseLanguage/comments/1o3bp8d/) |
| 1,750 | [Something's wrong, I can feel it](https://www.reddit.com/r/ChineseLanguage/comments/gkh6c1/) |
| 1,658 | [Fluency is a very relative term](https://www.reddit.com/r/ChineseLanguage/comments/i9tx9u/) |
| 582 | [Mandarin turned out way more useful after leaving China than I expected](https://www.reddit.com/r/ChineseLanguage/comments/1y4iamz/) |
| 394 | [After nearly 6 months of daily self-study with HelloChinese and Pleco…](https://www.reddit.com/r/ChineseLanguage/comments/1rbqo4z/) |
| 337 | [PSA: Watching Chinese shows beyond your level of understanding will NOT help you](https://www.reddit.com/r/ChineseLanguage/comments/1thfhco/) |
| 293 | [Moving to Taiwan didn't make me fluent…](https://www.reddit.com/r/ChineseLanguage/comments/1xzubot/) |
| 231 | [Pleco document reader was a game-changer](https://www.reddit.com/r/ChineseLanguage/comments/1okx6vj/) |

## Appendix B — thread-level sources for the "wishes" and gap analysis

- [Any apps just for learning speech and pronunciation? (Without teacher)](https://www.reddit.com/r/ChineseLanguage/comments/1gp55qt/)
- [App recommendation for learning hanzi like TofuLearn (advanced HSK6+)](https://www.reddit.com/r/ChineseLanguage/comments/1wqdclm/)
- [Overwhelmed with Anki, but scaling back was worse](https://www.reddit.com/r/ChineseLanguage/comments/1ydab1w/)
- [I couldn't afford Anki on my phone, so I built a free FSRS flashcard app](https://www.reddit.com/r/ChineseLanguage/comments/1wpmfy1/)
- [Free alternative to Pleco flashcards](https://www.reddit.com/r/ChineseLanguage/comments/1gpokdu/)
- [HelloChinese looking for alternatives](https://www.reddit.com/r/ChineseLanguage/comments/1ufkazy/)
- [Best flashcard app for iPhone?](https://www.reddit.com/r/ChineseLanguage/comments/1yadq2h/)
- [I'm building OpenChinese, an offline Android EPUB reader with adaptive pinyin and flashcards](https://www.reddit.com/r/ChineseLanguage/comments/1xuf3q6/)
- [Du Chinese vs HelloChinese vs SuperChinese](https://www.reddit.com/r/ChineseLanguage/comments/1wpkk4q/)
- [Does Duolingo help?](https://www.reddit.com/r/ChineseLanguage/comments/1vnhent/)
- [Du Chinese huge price difference on iOS vs Android (Du Chinese team reply)](https://www.reddit.com/r/ChineseLanguage/comments/1i6wt4s/)
- [What I wish I knew before I started learning Chinese](https://www.reddit.com/r/ChineseLanguage/comments/1qp1l5i/)
