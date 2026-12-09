# Lianxi theme proposals

Three static, phone-width directions for a warmer and more authored Lianxi. Each HTML file is self-contained apart from optional Google Fonts; local CJK fonts render the hanzi. Open the files directly in a browser.

> ✅ **Decision (2026‑12‑09): Theme B — The Study Club approved** for implementation. A and C remain archived as alternates.

- `theme-a.html` — **Margin & Seal**
- `theme-b.html` — **The Study Club**
- `theme-c.html` — **Lamplight Library**

The mockups intentionally show the same dashboard, recall question, and correct-answer details for **一** so the comparison is about the visual and verbal system, not different feature sets.

---

## A — Margin & Seal

**One-line concept:** A quiet study desk of warm paper, editorial typography, pencilled marginalia, and restrained cinnabar stamps.

### Palette

- Paper: `#F2E8D5`; light answer paper: `#FBF4E5`; deeper paper: `#E6D8BD`
- Ink: `#2B2722`; softened ink: `#6D6255`
- Cinnabar accent: `#AE4431`; dark cinnabar: `#853222`
- Correct-answer sage: `#DCE2C8` with `#35452F`
- Functional tones: 1 `#08706C`, 2 `#4259AA`, 3 `#925005`, 4 `#AC335D`, neutral `#6D6459`

### Typography

- **Fraunces** for display and answer details; **Alegreya Sans** for UI and reading text.
- **Caveat** only for small, nonessential margin notes.
- **Songti SC / Noto Serif CJK SC / PingFang SC** for hanzi, with serif fallbacks.

### Motif and texture

Fine paper fibres, translucent tape, an uneven 练 seal, dotted answer rules, and slightly rotated paper stacks. The composition has an editorial grid underneath, but the visible edges feel placed by hand rather than generated as identical cards.

### Motion and feel

Paper slips could settle with a 2–3 px shift and a 140 ms fade; a correct answer could “press” a small seal once. Inputs and progress stay still. No looping texture, bouncing characters, or confetti. Reduced-motion mode removes the settling and stamp press.

### Why it feels warm but polished

- **Two human voices:** Fraunces gives the product an editorial identity; tiny handwritten notes feel like encouragement from a tutor rather than SaaS onboarding copy.
- **Controlled imperfection:** Tape, offset stacks, and an irregular seal provide character while spacing, type hierarchy, and answer alignment remain exact.
- **A meaningful accent:** Cinnabar marks actions and small moments of completion instead of coating every surface in a generic brand color.
- **Chinese references serve the format:** Paper and seals support the study ritual; there is no faux-calligraphy UI, ornamental cliché, or costume pastiche.
- **Future art has a natural home:** The mascot can appear as a small ink-and-seal bookplate; the garden can become a pressed-leaf herbarium; gacha rewards can arrive as stamped paper envelopes or collectible seal impressions.

### Risks and guardrails

- Paper texture must remain nearly invisible behind body copy; all essential text sits on the lightest paper with ink, not over tape or fibers.
- Handwriting is decorative only. Instructions, counts, answers, and controls never use Caveat.
- Pinyin tones stay on `#FBF4E5`; decorative cinnabar is never substituted for a tone color. Keep the numeric legend and marked pinyin so color is not the only cue.
- Tone 3 and cinnabar are both warm; they should not sit adjacent without the tone label. Verify all five tones in grayscale and common color-vision simulations before implementation.
- Seal edges and cultural motifs need restraint. One or two stamps per view is enough.

---

## B — The Study Club

**One-line concept:** A friendly seventies community noticeboard crossed with a pocket sticker book—playful in shape and voice, but with no points, prizes, or visual noise.

### Palette

- Butter field: `#F1D587`; pale butter: `#F8E7B3`
- Cream working surface: `#FFF5DF`
- Plum ink: `#43243F`; softened plum: `#71566C`
- Tangerine accent: `#E76543`
- Schedule papers: pink `#EFB5AF`, lilac `#C9B8D8`
- Correct-answer pistachio: `#CFDDA5`
- Functional tones: 1 `#006F66`, 2 `#5644A5`, 3 `#824600`, 4 `#A92055`, neutral `#655B60`

### Typography

- **Bree Serif** for warm, slightly retro display type.
- **Nunito Sans** for compact UI, controls, counts, and tone labels.
- **Shantell Sans** for short handwritten-style stickers and notes only.
- **PingFang SC / Hiragino Sans GB / Microsoft YaHei** for sturdy, highly legible hanzi.

### Motif and texture

Die-cut labels, thick plum ink outlines, offset print shadows, hand-drawn underlines, sparse dots, and irregular corner radii. The two schedules use different colored paper and opposing tilts; they do not look like a repeated SaaS card component.

### Motion and feel

Buttons can depress by the depth of their offset shadow, and a new schedule can arrive like a sticker being placed. Correct feedback gets one small star-print motion, then rests. Avoid springy loops and mascot-like UI motion until the actual art layer exists; the current experience remains a calm study flow.

### Why it feels warm but polished

- **A recognizable personality:** Butter, plum, tangerine, and Bree Serif create a specific place—a neighborhood study club—not another neutral productivity dashboard.
- **Friendly without infantilizing:** The copy encourages a small practice session but never awards fake points or talks down to the learner.
- **Craft comes from print logic:** Consistent ink weights and offset shadows make the irregular stickers feel like a coherent print system rather than random wobbling.
- **Color does organizational work:** Pink words and lilac hanzi make schedule types memorable without adding icons or dashboard chrome.
- **Future art is already native:** A mascot can be the club’s die-cut badge; the garden can be a sticker-book windowsill; gacha can use paper sticker packets and collectible club stamps rather than a separate game universe.

### Risks and guardrails

- This is the loudest direction. Limit each view to one large colored field, two schedule colors, and one accent; additional gamification art must replace decoration, not pile onto it.
- Shantell Sans can harm scanning if overused. Keep it out of paragraphs, form hints, and functional labels.
- Pinyin tones appear only on cream (`#FFF5DF` or `#FFF9E9`), never directly on butter, pink, lilac, or tangerine. The tone 3 brown and tone 4 raspberry must remain darker than decorative accents.
- Thick outlines can make small screens feel crowded. Preserve the mockup’s open prompt area and avoid adding extra badges around the study input.
- Check plum text and controls at small sizes, and retain the written tone names for redundant, non-color-only identification.

---

## C — Lamplight Library

**One-line concept:** A late-evening reading table with warm pools of light, bookplate details, and the quiet satisfaction of making a character familiar.

### Palette

- Night field: `#23212B`; raised surface: `#2D2832`; deep ink: `#1B1921`
- Paper text: `#F0E3C8`; softened paper: `#D5C8B2`; muted notes: `#B4A89B`
- Lamplight gold: `#DCA858`; dark gold: `#9C733D`
- Bookmark wine: `#75434E`
- Correct-answer sage: `#CBD4B4` with `#2C3829`
- Functional dark-surface tones: 1 `#78D6B0`, 2 `#8FC9FF`, 3 `#F0BC69`, 4 `#F49ABC`, neutral `#C9BEB1`

### Typography

- **Cormorant Garamond** for large display, hanzi-entry framing, and italic margin lines.
- **Karla** for UI, inputs, hints, counts, and all small functional text.
- **Songti SC / Noto Serif CJK SC / PingFang SC** for the printed-character quality of hanzi.

### Motif and texture

Ex-libris bookplates, bookmark tabs, folio numbers, fine double rules, and a restrained gold lamp glow on a plum-black field. The schedule entries sit like two differently shelved volumes rather than floating white cards.

### Motion and feel

Answer details could reveal with a short vertical page-fade, while the progress rule gains a soft pool of gold. Bookmark tabs may shift a few pixels on selection. Keep motion slower than B but under 220 ms; no flickering-light effect, parallax, or animated atmosphere. Reduced-motion mode uses simple state changes.

### Why it feels warm but polished

- **Warmth comes from ritual:** “A quiet round” and “Turn the page” frame study as a personal reading habit, not productivity optimization.
- **The dark palette is domestic, not corporate:** Plum-black, parchment, and gold evoke lamplight rather than a finance dashboard’s navy-and-neon dark mode.
- **Small authored details reward attention:** Folio marks, bookmarks, and inset bookplate rules make the interface feel bound and assembled.
- **Typography creates intimacy:** Cormorant provides a literary voice while Karla keeps the actual learning controls clear and contemporary.
- **Future art can stay atmospheric:** The mascot can live in an engraved ex-libris plate; the garden can become a moonlit terrarium or pressed midnight herbarium; gacha rewards can be foil-stamped entries and illustrated bookplates.

### Risks and guardrails

- A dark-first direction needs an explicit product decision and a complementary light theme for daylight/outdoor study. Do not simply invert these tokens to produce that light theme.
- Cormorant is unsuitable for tiny UI text; all functional copy stays in Karla at readable sizes.
- The light tone palette is designed only for dark answer surfaces. Never reuse these hex values on a light answer card.
- Tone 3 amber is intentionally close to lamplight gold; retain the numeric labels, separate decorative gold from pinyin, and test tone 1/2/3/4 discrimination under color-vision simulation.
- Muted labels and thin rules must not fall below readable contrast on real phone displays. Decorative folio text may be faint; instructional text may not.

---

## Shared guardrails for whichever direction is chosen

1. **Tone colors are functional tokens, not theme accents.** Keep all five perceptually distinct, retain marked pinyin and the numeric legend, and verify contrast on the exact answer surface.
2. **Texture stays behind the content.** Paper grain, dots, glows, and print offsets should disappear before they interfere with reading or input affordances.
3. **Handmade does not mean imprecise.** Rotations and irregular edges belong on decoration; tap targets, form alignment, answer typography, and navigation remain disciplined.
4. **Leave air for later art.** Mascot, garden, and gacha should inherit the chosen metaphor and replace some decorative details—not be layered on top of every motif shown here.
5. **Fonts are progressive enhancement.** The mockups have local serif/sans/CJK fallbacks; an implementation should test font-loading shifts and Chinese glyph coverage on iOS and Android.
