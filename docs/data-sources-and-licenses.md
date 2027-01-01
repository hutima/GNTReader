# Data sources and licenses

All corpus data is fetched at runtime from public sources or bundled as tiny
fixtures. App code is MIT. No paid or restrictively-copyrighted translation
is included, and none may be added except the BSB, the ASV, the World English Bible for books the BSB lacks, and machine translations made for this app (see ADR-0001 and its amendments).

| Data | Source | License | How used |
| --- | --- | --- | --- |
| Greek NT text + morphology (SBLGNT Lowfat) | [Clear-Bible/macula-greek](https://github.com/Clear-Bible/macula-greek) `SBLGNT/lowfat/` | MACULA Greek: CC BY 4.0; SBLGNT text © Society of Biblical Literature, CC BY 4.0 | Fetched per book on demand; John 1 sliced into a bundled fixture (`public/fixtures/gnt/`) |
| Hebrew OT text + morphology (WLC Lowfat) | [Clear-Bible/macula-hebrew](https://github.com/Clear-Bible/macula-hebrew) `WLC/lowfat/` | MACULA Hebrew: CC BY 4.0; Westminster Leningrad Codex: public domain | Fetched per chapter on demand; Genesis 1 bundled as fixture (`public/fixtures/ot/`) |
| Greek OT text (Swete Septuagint) | [First Thousand Years of Greek / Open Greek and Latin](https://github.com/OpenGreekAndLatin/First1KGreek/tree/eb81494731fd632f582c4b94634127bdbd596b43/data/tlg0527), Henry Barclay Swete (ed.), *The Old Testament in Greek* | Digital TEI: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), Harvard College Library and the contributors identified in the linked TEI headers | 55 pinned Swete TEI XML files (including `grc2` for Sirach), modified and served from `public/lxx/` by book, with no GitHub fallback. GNT Reader corrected scan errors, restored missing verses, renumbered two verses and put the capital opening words in lower case; each changed TEI header has a `<change>` entry, and `scripts/generate/lxx-scan-corrections.json` lists the differences. The reader extracts running Greek and headings, normalizes whitespace, omits editorial notes, and retains source verse labels and order. The extracted text carries the same license. |
| Swete corrections | Christoph Jasinski, [LXX-Swete](https://github.com/sleeptillseven/LXX-Swete/tree/b54817435e4de153d045fd418385843b1bc716fa), texts/DONE | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Selected readings integrated with reader punctuation, opening typography and verse numbering. Changes include Ruth 1:2, Joel, Obadiah and Haggai. Adapted Greek remains under CC BY-SA 4.0. |
| Swete comparison and 1 Kingdoms 4:22 and 8:22, 2 Kingdoms 23:30, 3 Kingdoms 1:49 and 18:9 (lost clauses), Wisdom 3:5-3:17 supplements and Jeremiah 45:6 closing clause | Eliran Wong, [LXX-Swete-1930](https://github.com/eliranwong/LXX-Swete-1930/tree/1d3efc3c63bd384a4f3f07ed37eef54b0d45ac33), Greek supplied by Pasquale Amicarelli, checked against [Bible Hub SEPD](https://biblehub.com/sepd/2_samuel/23.htm) | [GPL v3](https://github.com/eliranwong/LXX-Swete-1930/blob/1d3efc3c63bd384a4f3f07ed37eef54b0d45ac33/LICENSE) for the database | The supplied verses, now part of `public/lxx/`, have normalized Unicode and omit the internal bracketed number before the second name. Bible Hub headings are excluded. The printed volume skips 23:30. |
| Psalm 118:28–35 | H. B. Swete, [The Old Testament in Greek, II, p. 377](https://archive.org/details/oldtestamenting02swet/page/377/mode/1up) | Public domain printed text | Restored eight missing verses, checked against [Psalm 119:28–35 in Bible Hub’s numbering](https://biblehub.com/sepd/psalms/119.htm). |
| Daniel (Theodotion) 12:5–13 and Bel (Theodotion) 37–42 | H. B. Swete, [The Old Testament in Greek, III, pp. 575 and 593](https://archive.org/details/oldtestamenting03swet) | Public domain printed text | The digital edition had lost these two pages. Read from the scan and checked against Wong's transcription. |
| Greek OT text, fallback analyses, and glosses (Ecclesiastes, Tobit Sinaiticus, corpus fallback) | [Open LXX, the Greek Source Bible](https://openlxx.org/data/) (`gsb.sqlite.gz`, updated 2026-12-11, SHA-256 `2ff945f5bd5a7e1982d7539eaefce8579e60e89ade10c0a97b26183376c50895`) | CC0 1.0 | Supplies Swete TEI XML for Ecclesiastes (`030`) and Tobit Sinaiticus (`022`) under `public/lxx/`, compact fallback analyses for untagged Swete words (`scripts/generate/lxx-openlxx-fallback.json`), CC0 dictionary glosses (`src/io/lxxOpenLxxGlosses.json`), and contextual gloss evidence. |
| Greek OT contextual glosses | [Brenton's 1851 English Septuagint, eBible edition](https://ebible.org/bible/details.php?id=eng-Brenton) | Public domain | Editorial glosses tied to specific Swete words and a corresponding Brenton passage. The app bundles the glosses and source references. |
| Greek OT word analysis | [OpenScriptorium / Seth Kushniryk, `lxx-morph`](https://github.com/OpenScriptorium/lxx-morph/tree/c91f6b1e8fb3ba37df701e6ae31f675ace71a2b2), pinned Rahlfs annotations from Eliran Wong’s digital edition | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Per-word lemma, part of speech, parsing, and confidence adapted to the displayed Swete text by `npm run generate:lxx`. No Rahlfs running text is included. Generated book files load and cache on demand. |
| Strong's lexicon (Greek + Hebrew, compact JSON) | James Strong, Exhaustive Concordance (1890, public domain) via the Open Scriptures machine-readable edition; compact JSON as prepared in hutima/ScriptureDiagrammer `public/lexicon/` | Open Scriptures edition: CC BY-SA | Bundled (`public/lexicon/`, ~1.2 MB), fetched on demand at runtime, never precached |
| Dodson Greek definitions | [biblicalhumanities/Dodson-Greek-Lexicon](https://github.com/biblicalhumanities/Dodson-Greek-Lexicon) `dodson.csv`, pinned at `74f70358d4acfaf2f980bf2feb58ab7115cbbcbc` | Public domain; repository LICENSE is CC0 1.0 Universal | Fetched on demand from the pinned revision, indexed by Strong's number, and shown as the supplemental **Definition** in Greek token details; runtime-cached for offline reuse |
| Brown-Driver-Briggs Hebrew definitions + Strong's crosswalk | [openscriptures/HebrewLexicon](https://github.com/openscriptures/HebrewLexicon) `BrownDriverBriggs.xml` + `LexicalIndex.xml`, pinned at `21c9add13bc727d3a951361778e97e3ff7afd1ce` | Original BDB text: public domain; Open Scriptures machine-readable transcription / lexical-index mappings: CC BY 4.0 | Fetched on demand from the pinned revision; `LexicalIndex.xml` maps Strong's numbers (including augmented homographs) to BDB entry ids, and the app shows the distinct BDB `<def>` sense labels as the supplemental **Definition** in Hebrew token details; runtime-cached for offline reuse |
| Greek NT and Hebrew OT poetry layout | [Berean Standard Bible translation tables](https://berean.bible/downloads.htm), `Par` and original-language word alignment | Public domain | `src/ui/{gnt,ot}-poetry.json` mark line starts on MACULA word references for the reader |
| Lines and paragraphs of the Greek text | Lines: the `<l>` elements of the First1KGreek Swete text. Paragraphs: World English Bible Updated (`engwebu`, as below) | CC BY-SA 4.0; public domain | `scripts/generate/lxx_layout.py` writes `src/ui/greek-layout.json`. Psalm titles and turned-over line ends are joined again; paragraphs open only at the start of a verse, matched by meaning. About 2,100 verses that Swete prints as prose (poetry of the Prophets, Baruch 3:9-5:9) get lines by a punctuation rule of GNT Reader. |
| English of the Greek only books | [World English Bible Updated with Deuterocanon](https://ebible.org/bible/details.php?id=engwebu) (`engwebu`, USFM of 2026-12-25, SHA-256 `fed2d450e61f0deeb22cd003042b3aa9b27ee0864b461f2b493eb7afaf017064`) | Public domain; the name is a trademark for the unaltered text | `scripts/generate/english_lxx.py` writes `public/english-lxx/*.json`. The words are unchanged; the verses carry Swete's numbers. |
| English of Tobit (Sinaiticus), Odes, Psalms of Solomon and the Old Greek of Daniel, Susanna and Bel | Machine translation of the app's Greek, made for GNT Reader in December 2026 and not checked by a person | Follows the Greek it is made from (CC BY-SA 4.0) | Same script and folder. A warning floats over the text while it is open. |
| Berean Standard Bible running text (English edition) | [Berean Standard Bible](https://berean.bible/), through the [Free Use Bible API](https://bible.helloao.org/) | Public domain | Fetched per chapter on demand. The displayed text is modified: see "Changes to the BSB text" |
| BSB reverse interlinear (English edition, Gloss mode) | [Berean Standard Bible translation tables](https://berean.bible/downloads.htm), English phrases and their Greek/Hebrew words | Public domain | `scripts/generate/bsb_interlinear.py` writes `public/bsb-interlinear/*.json`, one file per book, loaded at runtime |
| English glosses / transliterations | Token-level `gloss`/`english`/`transliteration` attributes inside the MACULA files above | Same as their containing corpus (CC BY 4.0) | Gloss display mode; token detail panel |
| Gentium Book Plus (scripture face — Greek) | SIL International, via the `@fontsource/gentium-book-plus` package | SIL Open Font License 1.1 (`src/fonts/Gentium-Book-Plus-OFL.txt`) | Vendored woff2 (greek + greek-ext subsets, weights 400/700) in `src/fonts/`; scripture text and the logo Α/Ω |
| Noto Serif Hebrew (scripture face — Hebrew) | The Noto Project, via the `@fontsource-variable/noto-serif-hebrew` package, 6.0.1 | SIL Open Font License 1.1 (`src/fonts/Noto-Serif-Hebrew-OFL.txt`) | Vendored woff2 (hebrew subset, variable weight) in `src/fonts/`; all Hebrew text |
| Source Sans 3 / Source Sans Pro (UI face) | Adobe / SIL, via the `@fontsource/source-sans-3` package | SIL Open Font License 1.1 (`src/fonts/Source-Sans-3-OFL.txt`) | Vendored woff2 (latin + latin-ext subsets, weights 400/600/700) in `src/fonts/`; all non-scripture UI text |
| Word-study gloss distribution (Berean `@gloss`) | [Clear-Bible/macula-greek](https://github.com/Clear-Bible/macula-greek) `SBLGNT/lowfat/`, `@gloss` attribute only | Berean Interlinear Bible, public domain since 2023-04-30 | Generated at build time (`scripts/generate/wordstudy.ts` → `public/wordstudy/gnt.json`); the token-level display gloss elsewhere in the app uses the SAME attribute. The sibling `@english` attribute (Cherith, CC BY 4.0) is a different translation and is never read by the generator, so word-study stats stay invariant to it |
| Word-study derivation (Strong's Greek dictionary) | [morphgnt/strongs-dictionary-xml](https://github.com/morphgnt/strongs-dictionary-xml) `strongsgreek.xml`, by Dr. Ulrik Sandborg-Petersen | CC0 waiver (README.md: "To the extent possible under law, Ulrik Sandborg-Petersen has waived all copyright and related or neighboring rights to *Strong's Dictionary in XML with real Greek*") | Generated at build time into the same `public/wordstudy/gnt.json` (`d`/`dt`/`r` fields) — a handful of entries derive from a Hebrew-language `<strongsref>` (transliterated proper nouns); those are kept in the flattened text but excluded from the clickable derivation list (see `scripts/generate/wordstudy.ts`) |

## Changes to the BSB text

The BSB capitalizes pronouns for God. The reader shows them in lowercase unless they start a sentence, by the user's
wish (2027-01-01). Only case changes, in 11,321 words; every other character is the publisher's.

- `src/io/divinePronouns.ts` does this when a chapter or interlinear file is loaded. The files in
  `public/bsb-interlinear/` and the cached API responses keep the publisher's text, so regenerating them needs no extra step.
- A capital stays at the start of a sentence or quotation, and after a colon when a full clause follows, as the BSB
  does for other pronouns. A comma, semicolon, dash, new poetry line or new verse does not start a sentence.
- "One" stays in titles (Holy One, Mighty One) and in "the LORD is One". It is lowercase in "the one who sent me".
- Names keep their capitals ("The LORD Is My Banner", "Not My People"). So do section headings, which are in title case.
- `src/ui/DivineName.tsx` draws LORD and GOD in small capitals; the characters do not change.

The word glosses of the Greek New Testament (MACULA `@gloss`, Berean Interlinear) get the same change, in 4,693 words.
Greek has no quotation marks, so a capital stays after a full stop, question mark or raised dot, and after an
untranslated ὅτι that introduces speech. In the word-study chart and the lexicon, which list glosses outside a
sentence, these pronouns are always lowercase. The Hebrew glosses have no such capitals. The generated files and the
fetched XML keep the source's text. The World English Bible books are not changed.

The Sources sheet in Settings (`src/ui/SourcesModal.tsx`) is a short form of this document. Change both together.

## Changes to the Hebrew and Aramaic glosses

MACULA Hebrew divides the English of a written word over its parts from left to right: מַלְכָּ|א is "the | king" and
אֲב|וּךְ "of | your.father", so the ending has the meaning. `src/io/hebrewGlosses.ts` puts each English word back at the
part it translates when a chapter is loaded (14,998 written words; 990 are Aramaic). It works from the grammar of the
parts and the source's own words. It adds only "(the)" for an article without a word of its own, and "(to)" in place of the
mark "(cmp)" before speech. Seventeen words lose a stray "bring back" and one a repeated "fourth".
`src/io/hebrewSilentStems.json` is a GNT Reader list of literal senses for eight words that an
idiom leaves without a gloss, such as "(face)" in לִפְנֵי. The fetched XML keeps the source's text.

`src/io/aramaicGlosses.json` has GNT Reader meanings for 99 Aramaic entries of Strong's dictionary whose short gloss is
missing, cut off ("properly") or misleading. They were written by a model, compared with the Open Scriptures lexical index
(after BDB) and the translations in the text: `docs/review/aramaic-glosses.tsv`. Word windows name GNT Reader as their source.

`npm run generate:aramaic-strongs` writes `src/io/aramaicStrongs.json`, the 683 entries shown with (A): those that the
Open Scriptures `LexicalIndex.xml` (CC BY 4.0, pinned as above) has in its Aramaic part only.

## Greek OT chapter switching

The LXX reader uses Swete's chapter and verse labels. The chapter-opening crosswalk
in `src/io/lxxBooks.ts` draws on the [OpenScriptorium MT–LXX verse pairings](https://github.com/OpenScriptorium/lxx-morph/blob/c91f6b1e8fb3ba37df701e6ae31f675ace71a2b2/db/seeds/mt_alignment/README.md)
(CC BY 4.0, based partly on STEPBible.org / Tyndale House Cambridge TVTMS, also
CC BY 4.0) with edition-specific checks against Swete, including Jeremiah's
placement of the Ammon and Egypt oracles. It navigates by chapter opening.
The Greek book picker includes Psalm 151. Choosing Hebrew there opens the
Hebrew book picker because Psalm 151 has no Hebrew chapter in this reader.
All four Swete Jonah chapter openings match the Hebrew WLC openings by
chapter number. Both editions put the great fish at 2:1. See the
[Jonah import audit](verification/lxx-expansion.md#jonah-041) for the source
pins, print corrections, and link evidence. In Nahum, Hebrew 2:1 starts with
the messenger passage at Swete 1:15 and ends with the clause at Swete 2:1.
The edition switch uses verse anchors in both directions at this boundary.
See the [Nahum import audit](verification/lxx-expansion.md#nahum-042). All three
Habakkuk chapter-opening passages correspond by number in Swete and WLC.
In Zephaniah, Swete 3:1 starts at WLC 2:15, and WLC 3:1 starts at
Swete 3:2. See the [Zephaniah import audit](verification/lxx-expansion.md#zephaniah-044).

## Extend Greek OT parsing to more books

Register the shared book number or an edition-specific book number and title in
`LXX_WORKS` in `src/io/lxxBooks.ts`. Set the First Thousand Years of Greek
CTS work number, native chapter count, and matching OpenScriptorium filename
stem. Set `chapterLabels` if the edition uses named or nonconsecutive sections. Run `npm run generate:lxx -- <work>`, or omit the work number to rebuild
all registered annotation files. The generator uses the two pinned upstream
revisions in `scripts/generate/revisions.json`. Book assets contain dictionary
entries and indices into Swete verses, so differences in Greek punctuation and
numbering do not alter the displayed text. The generation report counts
annotated Greek word chunks, excluding unnumbered headings.

The importer accepts identical verse sequences under the same reference. It
uses shared three-word sequences to find confidently moved or changed verses
and requires a clear margin between candidates. It checks the exact Greek
spelling, with capitalization and contextual grave/acute handling, before
transferring each individual parse. Unmatched words remain readable. The
reader checks the verse fingerprint before applying the generated analysis.
The XML in `public/lxx/` holds the final text, including mixed-case book
openings, and fingerprints hash that text. Edit it with
`scripts/generate/lxx_text.py`, which also records each change.

Square brackets around restored running text stay visible in Greek display.
The shared tokenizer omits the bracket characters from lexical lookup
while retaining the letters, punctuation, and original chunk indices.
Notes remain outside the reading text. Audit the `bracketedVerses` inventory
in the [coverage report](verification/lxx-crosswalk-coverage.json) for each
new import and check unfamiliar marks against the printed edition.

For an editorial override, add a JSON array to
`scripts/generate/lxx-corrections/<work>.json`. Each entry records `ref`
(Swete chapter and verse label), `index` (one-based displayed whitespace
chunk), `word` (exact analysis word without restoration brackets or surrounding punctuation),
`annotation` (array of lemma, parse, part of speech, or `null` to remove
the analysis), and `note` (the basis for the decision). Generation rejects
stale or duplicate overrides. Regenerate the affected asset. Its file digest in
the download URL refreshes the runtime request and the normalized cache for the
affected work.

## Greek OT dictionary glosses

Source: [STEPBible TBESG](https://github.com/STEPBible/STEPBible-Data/blob/5de0a47f35f0fc13dfe1430d104e5db8a4285f9c/Lexicons/TBESG%20-%20Translators%20Brief%20lexicon%20of%20Extended%20Strongs%20for%20Greek%20-%20STEPBible.org%20CC%20BY.txt), by Tyndale House Cambridge and STEPBible.org ([source and attribution](https://stepbible.github.io/STEPBible-Data/)). Its file header explicitly permits inclusion in software and reformatting under CC BY 4.0, requests attribution and asks that the original file not be mirrored. We ship only a transformed subset of its brief gloss column, not the source file or full definitions. The original dataset is the source of record.

`npm run generate:lxx-glosses -- 001 027 041 042 043 049 050` consumes the existing per-work Swete morphology assets after `npm run generate:lxx`. The generator downloads the pinned TBESG revision through the shared harness. It finds accent-folded candidates, then requires the same accented headword and compatible POS (participles/infinitives use the verb lemma), rejects unclassified or ambiguous homographs, and combines explicit sense splits under the same extended and unified Strong's IDs. Low-confidence annotations, unmatched entries and unreviewed multiword headwords remain Greek. The output is per-work, deterministic and bundled with the app shell so even a previously cached normalized chapter can use it offline. Original text, fingerprints, headings and native verse references are unchanged. Glosses are dictionary aids, not contextual translations. The same display preference is shared across editions; LXX vocabulary marking and NT word-study links are intentionally unchanged.

Initial coverage (denominator = aligned Swete word chunks; excludes unmatched chunks and headings):

| Work | Distinct lemma/POS keys | Glossed / aligned | Coverage |
| --- | ---: | ---: | ---: |
| Genesis | 1344 | 22271 / 25579 | 87.1% |
| Psalms | 1688 | 27527 / 29561 | 93.1% |
| Jeremiah | 1563 | 23233 / 25324 | 91.7% |

## Greek OT to NT lexical crosswalk

`npm run generate:lxx-crosswalk` produces one shared index for all annotated
`LXX_WORKS`, plus [per-work coverage](verification/lxx-crosswalk-coverage.json).
It checks the fingerprinted Swete alignments against the text in `public/lxx/` and
the pinned Rahlfs annotation sources listed above, and compares them with the pinned
MACULA SBLGNT Lowfat revision in `scripts/generate/revisions.json`. The NT walk
uses the reader's token deduplication, ordering, reference parser and part of
speech. The generator checks every linked NT count against the existing
Strong's-keyed word-study index from that revision.

The generated crosswalk is a CC BY 4.0 adaptation. It redistributes normalized
lemma/POS keys derived from the OpenScriptorium Rahlfs annotations, NT lemmas
and occurrence metadata from Clear-Bible MACULA Greek (SBLGNT), and selected
unified lexical IDs from [STEPBible.org / Tyndale House Cambridge TBESG](https://stepbible.github.io/STEPBible-Data/).
The pinned [TBESG file](https://github.com/STEPBible/STEPBible-Data/blob/5de0a47f35f0fc13dfe1430d104e5db8a4285f9c/Lexicons/TBESG%20-%20Translators%20Brief%20lexicon%20of%20Extended%20Strongs%20for%20Greek%20-%20STEPBible.org%20CC%20BY.txt)
permits transformed redistribution in software and requests that the original
file stay at its source. No running text, TBESG definitions, or original TBESG
rows are copied into the crosswalk. Swete remains separately CC BY-SA 4.0.

The matcher uses accent folding to find candidates. It checks each headword
with its accents and breathings intact after case, sigma and Unicode
normalization. Participles and infinitives resolve under the verb lemma.
Distinct extended and disambiguated IDs can split homographs or senses.
The normal path requires compatible POS and a unique TBESG identity, and
accepts explicit spelling links and same-extended-ID sense splits. Plain
multiword TBESG phrases are looked up as phrases and do not compete with
their individual components. An exact, independently verified Greek
bucket can also use a TBESG row whose unified ID cross-references Hebrew.
The Hebrew ID records provenance and never joins Greek headwords.

One NT lexeme can span several Strong's buckets where TBESG explicitly
relates the forms, MACULA assigns all member tokens the same accented
lemma and compatible lexical POS, and each bucket agrees with its
word-study count. A reviewed family file records the specific exceptions
for tag conventions and forms that TBESG indexes separately, such as
the suppletive εἶπον and ἐρῶ of λέγω. Generation checks those exception
rows against the pinned sources. Incomplete or mixed buckets, unresolved
single-word homographs, and conflicting POS without a reviewed basis
remain unlinked. Identical English glosses play no role in matching.

The shared index maps an accented LXX lemma/POS key to a MACULA Strong's
study key, and stores the NT lemma, TBESG unified ID, total token count and up
to three distinct verse examples per target. When several verified buckets
share the study key, the index records their individual IDs and the panel
combines their NT counts and gloss distributions. Examples favor different NT
books. The panel keeps the Swete analysis intact and labels the NT links
as shared lexemes whose meaning can vary by passage. The links and counts
ship with the app shell. The destination chapter and expanded NT word study
use their normal caches when offline. Mirrored NT text should use the same
pinned MACULA revision for matching references and counts.

### Pilot coverage

| Work | Greek words | Annotated | Glossed | Distinct lemmas | Matched NT lexemes | Matched types | Matched occurrences (annotated / all) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Genesis | 32,154 | 25,579 | 22,271 | 1,568 | 941 | 941 / 1,619 (58.1%) | 21,271 (83.2% / 66.2%) |
| Psalms | 34,231 | 29,561 | 27,527 | 1,899 | 1,140 | 1,140 / 1,968 (57.9%) | 25,053 (84.8% / 73.2%) |
| Jeremiah | 28,768 | 25,324 | 23,233 | 1,780 | 1,074 | 1,074 / 1,820 (59.0%) | 21,056 (83.1% / 73.2%) |

| Work | Ambiguous types / occurrences | Unmatched types / occurrences | Low-confidence-only types / excluded occurrences |
| --- | ---: | ---: | ---: |
| Genesis | 251 / 3,180 | 422 / 1,086 | 5 / 42 |
| Psalms | 259 / 2,886 | 557 / 1,510 | 12 / 112 |
| Jeremiah | 245 / 3,109 | 493 / 1,102 | 8 / 57 |

Greek word counts use numbered Swete verse chunks, excluding headings.
Annotated counts include low-confidence analyses. Gloss counts in the original pilot table use the dictionaries at the time of the occurrence audit. The representative-gloss table tracks current coverage. A type is an accented lemma plus lexical POS. Types
with mixed annotation confidence use the status of their eligible occurrences.
Ambiguous includes unresolved lexical evidence, e.g. a conflicting POS tag,
a proper name shared by several referents or multiple recorded Strong's
buckets. Unmatched means there was no compatible NT candidate under these
rules. Treat that label as provisional when measuring LXX-only vocabulary.

### Next stages

The [ranked unlinked lemma report](verification/lxx-unlinked-lemmas.json)
counts eligible annotated occurrences by accented lemma and lexical POS.
Its baseline leaders included ἐν (2,045), εἰς (1,199), οὐ (965), πᾶς (963),
οὗτος (673), ὅς (615), μή (547), ἀπό (537), and ποιέω (387).
Among the entries still awaiting audit, πᾶς is now the highest priority.

The occurrence audit adds five verified targets, from 1,688 to 1,693.
The counts below include all tokens verified under the pinned MACULA snapshot
and reviewed rules. Verse examples come from those same tokens. The reader
withholds aggregate Strong’s Word Study statistics for these entries because
they can count a different set of tokens.

| Lemma | Verified NT tokens | Audit evidence |
| --- | ---: | --- |
| ἐν | 2,737 | 2,734 G1722 tokens plus three PREP tokens spelled and lemmatized ἐν in G1519 (Acts 2:5, Acts 9:21, Luke 23:42). TBESG identifies G1722 as ἐν and G1519 as εἰς. |
| εἰς | 1,759 | G1519 prepositions with accented lemma εἰς and matching surface. Excludes the three ἐν tokens. |
| ποιέω | 568 | 566 G4160 verb tokens plus ποιοῦσιν (present active indicative, Luke 23:34) and ποιήσας (aorist active participle, 1 Corinthians 5:2) mislabeled G4610. The four actual Σιλουανός tokens in G4610 remain separate. TBESG’s G4160 senses unify at G4160G. |
| οὐ | 1,622 | G3756 negative forms οὐ, οὐκ, οὐχ and accented οὔ (including contextual grave). Includes 1,605 tokens lemmatized οὐ and 17 lemmatized οὔ with negative morphology. Excludes the relative adverb οὗ in Acts 20:6, whose separate TBESG ID is G3757. |
| μή | 1,037 | G3361 tokens spelled μή or μὴ and lemmatized μή, tagged as particle, adverb or conjunction with compatible morphology. Excludes five distinct μήγε tokens. |

| Work | Linked words before → after | Change | Share of all Swete words before → after | Distinct NT lexemes before → after |
| --- | ---: | ---: | ---: | ---: |
| Genesis | 20,101 → 21,271 | +1,170 | 62.5% → 66.2% | 936 → 941 |
| Psalms | 23,100 → 25,053 | +1,953 | 67.5% → 73.2% | 1,135 → 1,140 |
| Jeremiah | 19,036 → 21,056 | +2,020 | 66.2% → 73.2% | 1,069 → 1,074 |

The [Swete work inventory](verification/lxx-expansion.md) records source and
alignment readiness beyond the pilot. The crosswalk discovers works through
`LXX_WORKS`, including Baruch, which has its own Swete identifier and no
Hebrew reader counterpart.

### Representative inline glosses and editorial coverage

Both and Gloss show one dictionary gloss for each eligible Swete token.
The default is the leading sense, with a small set of reviewed choices
for common alternatives. For example, the inline article ὁ shows “the”.
Word details retain the full dictionary gloss and show its source. These
glosses are lexical reading aids and can differ from a contextual translation.

The generator recognizes TBESG’s proper-name and numeral classes and uses
the unique primary gloss where explicit sense rows point to that same
headword and identity. `src/io/lxxEditorialGlosses.json` adds GNT Reader
glosses for known gaps and tagging differences. Editorial entries key on
accented lemma and lexical POS, for example `pronoun|τίσ` and `pronoun|τισ`.
Low-confidence morphology and unresolved source identities continue to
limit coverage. Editorial English is independent of the evidence used to
create cross-corpus links. The combined lexicon shows one definition per word
and names the sources of its glosses. Words whose meaning differs between the LXX
and the NT have one for each, from `src/io/lxxNtSenses.json`: GNT Reader glosses,
written by a model and checked against a sample of their verses.

| Work | Glossed occurrences before → after | Share of annotated words before → after | Share of all Swete words before → after |
| --- | ---: | ---: | ---: |
| Genesis | 22,271 → 25,378 | 87.1% → 99.2% | 69.3% → 78.9% |
| Psalms | 27,527 → 29,308 | 93.1% → 99.1% | 80.4% → 85.6% |
| Jeremiah | 23,233 → 25,134 | 91.8% → 99.2% | 80.8% → 87.4% |
| Baruch | 2,127 → 2,250 | 93.2% → 98.6% | 82.1% → 86.9% |

### Combined Greek lexicon

Open Settings → Browse Strong’s lexicon → LXX + NT. Searches accept accented
and plain Greek. Exact accented matches rank first. Counts and links are
corpus-specific, with up to three verse examples per entry for each LXX work
and each NT book. An entry window groups them by testament and book, and adds up
the spellings and parts of speech of the word. The LXX denominator is eligible annotated words. An LXX-only
result can have an NT candidate awaiting review. The same applies to some
NT-only results with a possible LXX match.

`npm run generate:hebrew-lexicon` emits `public/wordstudy/hebrew-lexicon-v1.json`
from the pinned macula-hebrew (WLC) files: for each bare Strong’s number its count
and first three verses in every book of the Hebrew OT. MACULA gives the article, prefixes and
endings numbers of its own with a letter (`0001b`), unrelated to the entry of the same number. They are told
from real words with a letter (`1254a`) by part of speech (`isGrammaticalPart` in `src/io/strongs.ts`, with its
exceptions) and not counted. The command also writes `src/io/hebrewNumbersWithoutEntry.json`, the 47 numbers without
an entry; three of them are words (`OTHER_WORDS` in the script). H1932 counts the Aramaic pronoun `1931b`.

`npm run generate:roots` emits `public/wordstudy/roots-v1.json`, the words of each
root. Hebrew: the `etym` links of the Open Scriptures `LexicalIndex.xml` (after BDB),
then the plain "from" and "corresponding to" of `HebrewStrong.xml`, which also join
Aramaic words to Hebrew roots (`openscriptures/HebrewLexicon`, CC BY 4.0, pinned as above).
Greek: Strong's derivations for NT words, kept only where the spelling bears them out;
other LXX words are grouped by prefix, stem and ending (`scripts/generate/greek-roots.ts`).
Corrections by hand are in `scripts/generate/greek-roots-review.json`. Words of a root
count as similar when their English definitions share enough (`scripts/generate/meanings.ts`); for Hebrew the MACULA `english`
of the words in context count as well.

`npm run generate:lxx-crosswalk` emits three sorted shards under
`public/wordstudy/greek-lexicon-v1-*.json`. They contain 1,693 shared entries,
3,911 NT-only entries and 1,610 LXX-only entries in the original pilot.
Baruch expands the same index to 1,705 shared, 3,899 NT-only and 1,644 LXX-only
entries. The original pilot books retain their previous crosswalk counts. NT-only entries are MACULA source groups keyed
by Strong’s, accented lemma and lexical POS. LXX entries use annotated lemma
and POS. Approved crosswalk entries combine the explicitly verified NT group
and the linked Swete attestations. For mixed buckets the counts, glosses and
examples come from the verified MACULA token subset. The NT glosses reuse the
existing word-study index for whole verified buckets and use its same Berean
Interlinear source column (public domain) for subsets. Swete locations and
Rahlfs-derived analyses retain their source attribution above. The LXX glosses include the transformed TBESG subset (CC BY 4.0) and GNT Reader editorial glosses. The app
loads the shards on demand and the service worker caches them under a
content-derived revision for offline access after opening the lexicon once.

Combined entry IDs for verified matches use the primary NT Strong’s key
(`nt:G746` for ἀρχή). Each row also retains corpus source IDs independently
of its current membership, such as `nt:G746:noun|ἀρχή` and
`lxx:noun|ἀρχή`. Unmatched source IDs use those same spellings as their row
IDs, so a later link can resolve the old ID through its source membership.
These IDs use the accented lexical key. Accent folding is only a search
operation. Future review must keep a released rollup ID as an alias when
reassigning a primary or retiring a whole rollup, and require explicit
resolution if an old ID could lead to multiple new entries. Book IDs,
counts and example verse order never determine identity.

The existing known-word store uses language plus source lemma. Preserve
those marks and their backup/export representation when introducing a
versioned shared ID store. A token from a verified match could resolve
its corpus source ID to the shared ID and use one “Mark word known” state
for both reader editions. Keep unresolved or multiply mapped legacy marks
in their original store. A same-headword, same-POS ambiguity with no
source disambiguator needs review before it can participate. Known-form
keys add the source parse signature and remain edition-specific until
feature and surface-form equivalence is checked across tagsets.
The combined browser reads these data purely for display.

## Generated data

| Data | Source | License | How used |
| --- | --- | --- | --- |
| Vocabulary-progress index (`public/progress/{gnt,ot}.json`, + `ot-N.json` shards if sharded) | Built by `npm run generate:progress` (`scripts/generate/progress.ts`) from the same pinned `macula-greek`/`macula-hebrew` revisions above | CC BY 4.0 — the `L`/`P` arrays contain lemmas and parse signatures (source-derived text), not just counts, so this generated file carries the same MACULA provenance as the corpus rows above, even though no running scripture text is shipped | Fetched on demand by the Settings → "Vocabulary progress" modal (`src/ui/ProgressModal.tsx`); never precached, runtime-cached like other corpus data (`src/sw.ts`); see ADR-0003 |

`scripts/generate/harness.ts` fetches pinned upstream files (never a runtime
fetch of an un-pinned ref) and parses them with the app's own
`src/io/lowfat.ts` under a DOM shim, so generated keys/tokens match the
runtime exactly. Both generated features above (the vocabulary-progress index
and the word-study index, whose two rows are in the main table above) share
this harness:

- Pinned revisions (repo + commit SHA + license) live in
  `scripts/generate/revisions.json`; generators only ever fetch that exact
  SHA, never a branch, into a gitignored local cache (`.generate-cache/`).
- `scripts/generate/wordstudy.ts` (`npm run generate:wordstudy`) emits
  `public/wordstudy/gnt.json` — see the two word-study rows above and
  `docs/adr/0002-generated-lexical-indexes.md` for the full design
  (identity, gloss normalization, derivation extraction, sizing).
- Supplemental Dodson/BDB definitions are runtime sources rather than generated
  artifacts. Their immutable revision SHAs live beside their URLs in
  `src/io/lexiconDefinitions.ts`; the service worker recognizes those exact
  pinned URLs and runtime-caches successful responses.
- The Strong's dictionary used for word-study derivations is a different
  machine-readable edition of the same public-domain Strong's data as the
  bundled lexicon. The bundled lexicon still drives the "Strong's" detail row
  and lexicon search; the generated index drives the "Word study" section;
  Dodson/BDB supply the separate supplemental "Definition" row.

### Greek OT (LXX) automated light syntax

No complete open-licensed MACULA-style clause/role syntax treebank exists for
the Septuagint (`UD_Ancient_Greek-PTNK` covers Genesis and Ruth only; GLAUx
uses automated AGDT dependency parses with mixed per-work licenses). GNT Reader
generates per-book, verse-fingerprinted light syntax files under
`public/lxx-syntax/<work>.json` for all 57 active Swete works using the same
9-role MACULA Greek taxonomy (`s`, `v`, `o`, `o2`, `io`, `p`, `vc`, `adv`,
`aux`) and innermost clause IDs/rules:

- Extraction (`npm run generate:lxx-syntax:extract`) uses the reader's own
  `sweteDocumentToChapters` parser to segment Swete strictly within the
  editor's sentence stops (`.`, `;`, `;`, `?`, `·`, `·`) and paragraph breaks
  (chapter starts, headings, and Swete paragraph-initial capitals after
  sentence stops; editorial `¶`/`§` collation marks excluded). Clauses may span
  verses within a single Swete sentence but never cross a sentence or paragraph
  boundary.
- Tagging (`scripts/generate/lxx-syntax-workflow.py`) runs Gemini Flash agents
  over extracted paragraphs/sentences with existing Swete morphology hints,
  validates exact word counts and role codes (retrying invalid sentences), and
  checkpoints chunks under `.generate-cache/lxx-syntax/chunks/`.
- Compilation (`npm run generate:lxx-syntax:compile`) deterministically derives
  each clause's constituent-order `clauseRule` (collapsing consecutive
  duplicate role codes), validates each file against `LxxSyntaxSchema`, and
  emits compact per-book JSON loaded lazily on demand and runtime-cached in
  `src/sw.ts` (`CORPUS_CACHE = 'corpus-v9'`, excluded from precache).
- Because these annotations are automated rather than hand-curated like
  MACULA SBLGNT/WLC, `DetailPanel` labels LXX syntax rows
  **Automated · provisional**.

### Regenerate the BSB reverse interlinear

Uses the same publisher TSV as the poetry layout below (same SHA-256).

```sh
python3 scripts/generate/bsb_interlinear.py bsb_tables.tsv public/bsb-interlinear
```

### Regenerate Greek poetry layout

Download the publisher's BSB Translation Tables TSV (input SHA-256
`aa2a9a0f004d015738cd1839c7c56c3be2549e0d4f4537090c2017268c223c60`),
and check out the MACULA Greek revision in `scripts/generate/revisions.json`.

```sh
python3 scripts/generate/poetry.py bsb_tables.tsv macula-greek/SBLGNT/lowfat > src/ui/gnt-poetry.json
```

The generator projects Berean poetry indents onto the SBLGNT word order.
It prints skipped boundaries for review where the line cannot be aligned,
such as reordered clauses. The reader uses the resulting word references
for display and plain-text copying.

Hebrew poetry uses the same publisher TSV and the pinned MACULA Hebrew
revision. Run the following command with the complete WLC chapter directory.

```sh
python3 scripts/generate/hebrew_poetry.py bsb_tables.tsv macula-hebrew/WLC/lowfat > src/ui/ot-poetry.json
```

Hebrew word parts are joined for alignment, with line breaks attached to the
first part of each word in the reader. Whole-book alignment accommodates
English/Hebrew verse-number differences, including Psalm titles. Ambiguous
boundaries are printed for review. Reviewed decisions live in
`scripts/generate/{nt,ot}-poetry-review.json`, keyed by the BSB verse and
original-language sort value. Each decision records a source-word anchor or
a reason to leave the phrase unsplit. Overrides are checked against the pinned
MACULA words during generation. The review covers the original 44 NT and 853
OT ambiguous proposals. Positive decisions preserve complete source phrases
when English word order prevents a direct transfer. Null decisions retain
the automatic result, including cases recovered by stripping BSB's Hebrew
paragraph marks from the alignment text.

The mobile margin rule follows the reading
direction, appearing on the right in Hebrew Original/Both and on the left in
Gloss mode.

Provenance notes:

- Fixture files are verbatim slices of the upstream XML (elements removed,
  none altered), so token-level data in fixtures carries upstream provenance.
- License texts live upstream; attribution is shown in the app README and
  this file. CC BY 4.0 requires attribution — keep these tables current when
  adding sources. (License identification: verified-by-reading upstream repo
  documentation and the reference app's source headers, 2026-07-06.)
- Explicitly NOT included: NIV, ESV, NASB, NRSV, NET or any other
  copyright-restricted translation; the 21 MB parallel-English alignment data
  from the reference app.


## LXX syntax coverage

LXX syntax release and its QC are complete on main (v1.1, 2026-12-30, cf10854): all 57 works, 601,565 words. Tags are automated and provisional. See [correction and verification instructions](restart.md#changing-lxx-text-or-data).

## Experimental Swete diagrams

The trees in `public/lxx-trees/` derive from the corrected Greek text, Swete corrections,
supplements, Open LXX and word analyses credited above. The same credits and licenses
apply, including [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) for the
adapted First1KGreek text. GNTReader added machine-generated syntax, rearranged words
into headed Lowfat groups and retained positional IDs for reading order. These trees
are provisional. They are separate from the flat clause and role data in `lxx-syntax`.

There is one compact JSON file per book, with the reader's glosses, Strong's numbers, verse
labels and punctuation; the glosses keep their sources as listed above. The files are served on
demand and excluded from precaching. Rewrite them with
`node --import tsx scripts/generate/publish-lxx-trees.ts` after any change to the Greek text,
the trees or the glosses; it stops if a word or sentence would differ from its source.
`public/lxx-verse-map.json` (`scripts/generate/lxx_verse_map.py`) gives the BSB verse for each Greek one.

