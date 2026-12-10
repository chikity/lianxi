# Content licenses

The offline content pipeline (`scripts/fetch-content.ts`, `scripts/build-content.ts`,
`scripts/import-content.ts`) derives the committed JSON in `src/content/` from the
sources below. This file records what was found in each installed package / upstream
file, quoting the source where useful.

## CC-CEDICT — `content/raw/cedict.txt`, `src/content/hsk1-words.json`, `src/content/hanzi.json`

- Upstream: MDBG, <https://www.mdbg.net/chinese/dictionary?page=cedict>
- Download URL used: <https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz>
- License: **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)**
  — <https://creativecommons.org/licenses/by-sa/4.0/>

The downloaded file's own header (as of the build date) states:

> `# CC-CEDICT`
> `# Community maintained free Chinese-English dictionary.`
> `# Published by MDBG`
> `# License:`
> `# Creative Commons Attribution-ShareAlike 4.0 International License`
> `# https://creativecommons.org/licenses/by-sa/4.0/`
> `# Referenced works:`
> `# CEDICT - Copyright (C) 1997, 1998 Paul Andrew Denisowski`

The generated `hsk1-words.json` and `hanzi.json` contain glosses and readings derived
from CC-CEDICT, so those files are redistributed under **CC BY-SA 4.0**. Attribution:
CC-CEDICT, MDBG, <https://www.mdbg.net/chinese/dictionary?page=cedict>.

## hsk30 (npm `hsk30@0.1.0`) — HSK 3.0 word levels

- Package: `hsk30@0.1.0` (devDependency; MIT)
- Upstream: <https://github.com/harukicoder/hsk30>
- License found: `package.json` → `"license": "MIT"`, and `LICENSE`:

> MIT License
>
> Copyright (c) 2026 Alvaro Serrano
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software …

Data used: `node_modules/hsk30/data/words-2021.json`
(`"standard": "gf0025-2021"`, `"source": "hsk30_words.tsv"`). The package README says:

> The word and character levels are facts from the official documents, and no
> ownership of them is claimed.

The HSK 3.0 / GF0025-2021 standard itself is an official Chinese government
document; the hsk30 package supplies the extracted level tables under MIT. Only
the level-1 membership (507 words) is used to select rows; wording and pinyin in
the generated files come from CC-CEDICT.

## hanzi-writer-data (npm `hanzi-writer-data@2.0.1`) / Make Me a Hanzi — stroke data

- Package: `hanzi-writer-data@2.0.1`
- Upstream: <https://github.com/chanind/hanzi-writer-data>
- `package.json` license field: `"license": "SEE LICENSE IN ARPHICPL.TXT"`
- The package ships `ARPHICPL.TXT` and `README.md`, which states:

> This data comes from the [Make Me A Hanzi](https://github.com/skishore/makemeahanzi)
> project, which extracted the data from fonts by [Arphic Technology](http://www.arphic.com/),
> a Taiwanese font forge that released their work under a permissive license in 1999.
> You can redistribute and/or modify this data under the terms of the Arphic Public
> License as published by Arphic Technology Co., Ltd. A copy of this license can be
> found in [ARPHICPL.TXT](https://raw.githubusercontent.com/chanind/hanzi-writer-data/master/ARPHICPL.TXT).

`ARPHICPL.TXT` is the **Arphic Public License**, which begins:

> ARPHIC PUBLIC LICENSE
>
> Copyright (C) 1999 Arphic Technology Co., Ltd.
> 11Fl. No.168, Yung Chi Rd., Taipei, 110 Taiwan
> All rights reserved except as specified below.

It permits copying, modification and redistribution provided the license text is
kept unaltered and modified files carry a notice of how/when they were changed
(sections 1–2). The generated `hanzi.json` embeds per-character `{strokes, medians}`
derived from this data; it is therefore distributed under the Arphic Public License.
The stroke data is **not** covered by MIT or CC BY-SA.

## Summary

| Source | Used for | License |
| --- | --- | --- |
| CC-CEDICT (MDBG) | words, pinyin, glosses, character readings | CC BY-SA 4.0 |
| hsk30 (`words-2021.json`) | HSK 3.0 / GF0025-2021 level-1 membership | MIT (package); levels are official facts |
| hanzi-writer-data / Make Me a Hanzi (Arphic) | stroke order `strokes` + `medians` | Arphic Public License (ARPHICPL.TXT) |

## hsk-sentences-audio (v1.2.2)

- Code: MIT (Copyright (c) 2026 hsk-sentences-audio contributors)
- Packaged sentence dataset: **CC-BY-SA-4.0** — https://github.com/no7z/hsk-sentences-audio/blob/main/ATTRIBUTION.md
- Derives vocabulary estimates from hsk30 (MIT, Alvaro Serrano) — same source we already ship
- 9,931 HSK 3.0 graded sentences with pre-tokenized words, pinyin, glosses, grammar tags
