# English for the books the BSB lacks

Goal (user, 2026-12-31): the same functions as the BSB has, for every LXX book that the BSB does not cover. Where no free translation exists, a machine
translation made for this app, with a floating warning while it is on screen.

## What the BSB edition can do, and what the new books need

| Function | BSB | New books |
|---|---|---|
| Listed in the picker's English tab | 66 books, two sections | A third section, "Greek only books", between the testaments |
| Chapter text, saved for offline use | HelloAO, cached | `public/english-lxx/WORK.json`, cached by the service worker like `/lxx/` |
| Switch between Greek and English at the same place | `counterpartStart` | Same book number, chapter and verse labels as Swete, so the place is the same |
| Gloss mode: English phrases over the original words | `public/bsb-interlinear/` | Same pair format; the machine translations are written that way from the start |
| Tap a phrase to open its word | `lookupBsbToken`, MACULA | The same lookup in the LXX chapter, by verse label |
| Label naming the edition | "BSB" | "WEB" or "Machine translation" |

## Sources

- **World English Bible Updated with Deuterocanon** (`engwebu`, eBible.org, public domain; zip of 2026-12-25, SHA-256 `fed2d450e61f0deeb22cd003042b3aa9b27ee0864b461f2b493eb7afaf017064`,
  in `.generate-cache/webu/`): 1 Esdras, Greek Esther, Judith, Tobit, 1-4 Maccabees, Psalm 151, Wisdom, Sirach, Baruch, Letter of Jeremiah (its Baruch 6), Daniel, Susanna and Bel in Theodotion (its Greek Daniel 1-12, 13, 14).
  Its words are kept as they are; only the verse numbers follow Swete. An altered text may not be called "World English Bible".
- **Machine translation** from the app's Greek (about 29,000 words): Tobit in Sinaiticus, Odes, Psalms of Solomon, and the Old Greek of Susanna, Daniel and Bel.
- **Still the BSB**: Judges (Alexandrinus) and 2 Esdras, as now. The BSB translates the Hebrew there.

## Steps (1 to 3 done 2026-12-31)

1. Machine translation: `.generate-cache/english/` (`brief.md`, `in/`, `out/`, `check.py`). Every Greek word is placed exactly once. The lead samples each part.
2. `scripts/generate/english_lxx.py` writes `public/english-lxx/*.json` from the WEB files and `out/`. About 45 chapters number their verses differently (Sirach 30-36, Greek Esther, 1 Esdras, Daniel 3-4): a map per chapter, checked by comparing
   the glosses of the Greek words with the English.
3. App: English book list, loader, switching, labels, offline cache, the warning, tests; phone and desktop check. Amend ADR-0001 (it allows only the BSB and ASV) and the licence table.
4. Interlinear for the WEB books (about 113,800 Greek words), in progress. Workers link each English phrase to its Greek words: `.generate-cache/english/align-brief.md`, `todo/`, `link/`, `check_link.py` (the English must come back
   letter for letter and every Greek word be placed once). `english_lxx.py` takes a book in as soon as all its parts are there. Parts without a `link/` file are open. Launch one agent (Sonnet) per 3-4 parts;
   each costs about 4% of a five-hour limit. An average above 1.8 Greek words per phrase is rejected as too coarse.

## Deuterocanon handoff

Shipped d858452 (1 Maccabees and Sirach boundary fixes), 04aebd0 and c25de25 (BSB and WEB English poetry in both modes), and e8196e0 (publish-swete.ts, 57 works and 1,163 XML chapters in public/lxx-lowfat for Diagrammer).

Interlinear drafts need review before proceeding. 024-1 fails check_link and 026-1 is partial. Review phrase boundaries and Greek coverage first. Greek poetry and the remaining items under “Next.” are pending. See docs/plans/english-deuterocanon.md for the working plan.
