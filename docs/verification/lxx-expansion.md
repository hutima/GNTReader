# Swete expansion

## Roadmap for the full Swete reader

**Scope and completion target.** Cover the entire Septuagint in the
reader’s chosen Swete edition. Aim for a useful English gloss on **100% of
running Greek words across the full LXX**. Apply the same scope to
the form index, shared Greek lexicon, word study, search, vocabulary
progress and offline reading. The eight imported works provide a baseline
for regression tests. The whole-LXX gloss percentage is unknown.

**Goal for a Koine learner.** Read a passage without repeatedly leaving
the reader. Tap for a short gloss, lemma and useful parsing, then explore
the same word in either corpus. A learner can use a well-supported gloss
while the precise parse or historical derivation remains unknown. Put
sources and alternate readings behind details. Reserve manual effort for
decisions that change what someone learns.

**Review dated 2026-12-28.** Build one inventory of Greek words, forms and
sources across the corpus. Resolve each reusable decision once. Keep book
boundaries for checking the edition, releasing content and downloading it.
The next implementation should measure reuse on unreleased works before
another manual book pass. This plan supersedes the sequencing suggestions
in the historical import notes below. No implementation is included here.

**Working sequence.** Stage all works in parallel → normalize
the Greek → index forms and lexemes → attach supported roots → link LXX
and GNT occurrences → review unresolved groups. Run dictionary lookup as
soon as a lemma is known. Neither a root nor a New Testament counterpart
is a prerequisite for a gloss.

For a short handoff, start with the [first checkpoint](#first-implementation-checkpoint).
See the [implementation order](#recommended-implementation-order) for
data work and the [parity table](#reader-parity-after-the-shared-data-is-available)
for reader changes.

### What counts as the full LXX

Start with **all 59 entries** in the [pinned inventory](#pinned-work-inventory).
These include alternate witnesses and fragments. They are not 59 separate
biblical books. Reconcile the manifest with the contents of all three
Swete volumes before declaring it complete. Add any omitted material to
the manifest with a stable ID. Include the deuterocanonical works, Greek
additions, Psalm 151, Odes, parallel versions and surviving fragments.
An absent Hebrew counterpart, morphology seed or NT match never removes
a work from scope.

| Status at the December 2026 baseline | Entries | Required work |
| --- | ---: | --- |
| In the reader | 8 | Preserve existing decisions and include these works in every full run. |
| Preliminary alignment only | 44 | Stage all together. Measure actual gloss coverage and surface exceptions across the entire set. |
| Structure blocks import | 3 | Handle Odes subdivisions, Isaiah’s heading and the chapterless Letter of Jeremiah. |
| Source text missing from the pin | 4 | Locate or transcribe and verify Ecclesiastes, Vaticanus Judges, Sinaiticus Tobit and the Enoch fragments. Record provenance and reuse terms. |

The first run must produce a row for every entry, including failures.
Use the full manifest as the starting point for reports. A missing work
must appear as blocked with unknown word counts. Never substitute zero
words, silently drop the work or count a successful probe as a release.
Continue processing the other works while a blocker is resolved.

### Coverage of the imported works

[PR 46](https://github.com/hutima/GNTReader/pull/46) and
[PR 47](https://github.com/hutima/GNTReader/pull/47) both merged into
[main at 6848fc4](https://github.com/hutima/GNTReader/commit/6848fc4502418c9a3b07fe5faa0d3d04f442ba0a).
The rows below are successive snapshots. The 97.7% figure describes
recognized words in the eight imported works only. Do not extrapolate
it to the rest of the LXX.

| Snapshot | Works | Recognized words | Tagged | Dictionary gloss | Context only | Any gloss | Verified NT link |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Earlier main, 6ddbc03](https://github.com/hutima/GNTReader/tree/6ddbc03dc0ff3bb8f8a4a48dc0ed6c331224687a) | 7 | 100,884 | 87,355 | 86,732 | 0 | 86,732 (86.0%) | 73,143 |
| [PR 46, e9a3d34](https://github.com/hutima/GNTReader/tree/e9a3d346a9e93063c8f16285babfb54f66dde754) | 8 | 102,107 | 88,578 | 87,959 | 0 | 87,959 (86.1%) | 74,148 |
| [PR 47, ed4bd6a](https://github.com/hutima/GNTReader/tree/ed4bd6a64eabd4eb0e7ad78a7ffce5bf740a622a) | 8 | 102,121 | 97,308 | 97,308 | 2,414 | 99,722 (97.7%) | 79,993 |

Sum each work’s `counts` in [the crosswalk report](lxx-crosswalk-coverage.json)
at the corresponding revision. `glossed` counts dictionary hits. For the
last row add the [contextual records](https://github.com/hutima/GNTReader/blob/ed4bd6a64eabd4eb0e7ad78a7ffce5bf740a622a/src/io/lxxContextGlosses.json)
that pass the reader checks and have no tag at the same position. Baruch’s
boundary corrections explain the change from 102,123 to 102,121 within
PR 47. The older 97,306 figure predates those corrections.

- **Missing display glosses in PR 47** total 2,399 recognized words across
  Genesis (1,139), Psalms (688) and Jeremiah (572). Review another 38
  unrecognized Greek-containing chunks separately. Splits and joins can
  change the denominator. Headings are outside these running-text totals.
- **Missing analyses** total 4,813, including the 2,414 context-only words.
  All tagged words have dictionary glosses, though some parses retain
  alternatives. Habakkuk 2:5 and 129 places in Baruch illustrate why a
  complete gloss display can still leave gaps in word study.
- **Cross-corpus identity** is separate. Of 97,308 tagged occurrences,
  79,993 link to the NT, 12,273 are ambiguous and 5,042 have no match
  under current rules. The three combined lexicon files contain 1,782
  shared, 3,822 NT-only and 1,857 LXX-only rows. These are groupings under
  present evidence. Some will change with review.

### Why start with a corpus inventory

The current generator already loads TBESG and the shared editorial overrides
once per run. Per-book glossaries are generated outputs. Rewriting them as
a single hand-authored dictionary would miss the main bottleneck. For the
eight works every remaining recognized gloss gap lacks a tag. For a new
work we need to know which printed form belongs to which lexeme before
we can apply its dictionary gloss.

Two checks on PR 47 show where reuse is worthwhile.

- Union the keys in `src/io/lxx-glosses/*.json`. The 7,483 per-work
  entries reduce to 3,640 distinct accented lemma/POS keys. Of these, 588 use project overrides.
  No repeated key has conflicting dictionary text. This measures duplicated
  output. The editorial time saved still needs to be measured.
- Pool Genesis, Psalms, Jeremiah and Baruch. Map each positive entry ID in
  `public/lxx-morph/{041,042,043,044}.json` through `greekLexicalKey`.
  The pool already contains 775 of 959 distinct keys and covers 4,079 of
  4,324 tagged occurrences (94.3%) in the four prophets. This retrospective
  overlap uses the same final editorial decisions on both sides. It cannot
  predict automatic tagging accuracy or future labor savings.

**Recommended approach.** Build the entire attested vocabulary list and
inflected-form index early. Apply inherited glosses immediately where
identity is supported. Prioritize missing senses by how many occurrences
they unlock. Do not wait to write definitions for every rare form before
releasing useful books. Review individual passages for homographs,
divergent readings and context-dependent meanings.

### Evidence to reuse before writing new glosses

Keep the [source register](../data-sources-and-licenses.md) and
`scripts/generate/revisions.json` authoritative. Pin each input, verify its
checksum and record the edition, witness, reuse terms and attribution.
Separate the right to consult a source from the right to ship its data.

| Resource | Use in the next comparison | Limits |
| --- | --- | --- |
| First1KGreek Swete and printed facsimiles | Retain native text, labels, raw fingerprints and reviewed display corrections as the reference. | Compare alternate transcriptions before changing a reading. Keep independent witnesses separate. |
| [Open LXX data](https://openlxx.org/data/) and [method](https://openlxx.org/) | Test its Swete transcription, tagged forms, sense glosses, English alignments and transcription decisions in bulk. Start with the [PR 47 snapshot and digest](https://github.com/hutima/GNTReader/blob/ed4bd6a64eabd4eb0e7ad78a7ffce5bf740a622a/docs/verification/lxx-expansion.md#translation-assisted-contextual-glosses). | Different transcription and numbering. Coverage varies, translation includes drafts and Daniel is Old Greek. Check actual work and verse availability. A translation choice alone cannot certify a parse. |
| [OpenScriptorium](https://openscriptorium.org/posts/free-lxx-morphology) | Index all applicable Rahlfs seeds for forms, lexical POS, features, nearby words and confidence. Preserve the current verse aligner. | Rahlfs can differ from Swete. Source tags can be wrong. Record disagreements and shared upstream dependencies. |
| STEPBible TBESG, project overrides, MACULA and the current combined lexicon | Reuse reviewed senses, aliases, verified NT subsets, source IDs and corpus counts. | Keep NT usage distinct from LXX senses. Retain source credits and transformed subsets. |
| Brenton, [Hatch–Redpath I](https://archive.org/details/HatchRedpath1) and [II](https://archive.org/details/HatchRedpath2), [LSJ](https://github.com/helmadik/LSJLogeion) | Check difficult clauses, parallel attestations and rare senses respectively. Cite the page or entry for a decision. | A concordance gives attestations. A general Greek dictionary can include senses absent here. Check the specific digital edition before importing any text. |

### Recommended implementation order

#### 1. Process all works in parallel

Turn the [pinned inventory](#pinned-work-inventory) into a build manifest
separate from the public picker. Register every work and witness before
filtering for available inputs. Run acquisition, normalization and alignment
in parallel across works. Build the global vocabulary from all usable
inputs, including unreleased works. Recompute affected forms and identities
as blocked inputs become available. Keep provisional evidence identifiable
so unreviewed matches cannot overwrite released decisions.

- Store a stable work/witness ID, edition URI, exact filename, seed, source
  mappings, native labels and state (pending, blocked, staged or released).
  Keep the existing reader numbers. Generate `LXX_WORKS` for released works
  from this manifest. Share filename logic across `src/io/lxxBooks.ts`,
  the morphology, audit and crosswalk scripts, and the CI mirror list.
  Sirach needs `grc2`. Extend the hardcoded Brenton and Open LXX book maps
  in PR 47 only for verified correspondences.
- Fetch each pinned input once. Run independent per-work jobs with bounded
  concurrency and isolated outputs. Cache by input digest, rules and
  generator revision. A failure records its reason and lets other jobs
  finish. Never let workers write the shared lexicon. Reduce their results
  once in stable order and refuse to publish an unexplained missing work.
- Track parser issues (Odes, Isaiah’s heading and chapterless Letter of
  Jeremiah) separately from missing texts (Ecclesiastes, Vaticanus Judges,
  Sinaiticus Tobit and Enoch fragments). Keep both Daniel traditions
  distinct, including Susanna and Bel. Test Esther’s additions, Psalm 151
  and reordered Jeremiah against native labels. Hebrew switching can fall
  back to the picker when correspondence is unclear.

#### 2. Normalize transcription once, preserving the visible Greek

Use `src/io/lxx.ts` and `lxxMorphology.ts` for a shared tokenizer.
Retain raw verse text and fingerprint, printed display, lookup form and
a mapping between raw spans and displayed positions. Normalize Unicode,
apostrophes, duplicate verse markers and restoration brackets for lookup
only as justified. Preserve meaningful brackets across words and verses.
Regression cases include Genesis 1:22–23, καθ’ in 1:11, Jonah 2:5 and
the Baruch joins in PR 47.

Group malformed script, split/fused words and suspicious labels by pattern
across works. Fix recurring rules once. Check print only for unresolved
readings that affect a word or reference. Store exceptions with the expected
source and reason. Reject stale corrections and invalidate affected
alignments and contextual positions after a boundary change. Report both
recovered words and changes to the total.

#### 3. Build the full form list and lexeme inventory

Extend `scripts/generate/lxx-morphology.ts` and `lxx-glosses.mjs`.
Index all attested forms, including failures, before selecting review
items. Key each occurrence by edition, work/witness, native chapter and
verse labels, position and subposition. Keep the source revision and
fingerprint for validation. Use MACULA token IDs on the NT side.

1. Align by mapped passage, exact accented form and neighboring Greek.
   Compare the current Rahlfs transfer with a direct Swete alignment from
   Open LXX. Handle insertions, omissions and split verses explicitly.
   Reuse reviewed corrections first. Agreement on a lemma with several
   possible parses can support a gloss while keeping the parses distinct.
2. Pool form evidence across works. Record all possible lemma, POS and
   parse combinations with counts and examples. A form unique inside
   one book may be ambiguous across the corpus. Keep competing identities
   as candidates, never pick the most frequent one by default.
3. Group accepted analyses with `src/io/greekLexicalKey.ts`. Preserve
   accents and breathings, distinguish homographs and normalize lexical
   POS for participles and infinitives. Keep a disambiguator for distinct
   identities sharing a key. Emit the vocabulary list, counts by work,
   unmatched forms and a compact index from form to candidate lexemes.
   Missing lemmas must remain visible in the totals.
4. Generate one short learner gloss per supported lexeme or sense from
   existing overrides and TBESG. Use additional evidence for gaps.
   Preserve the full dictionary entry in details. Store contextual
   exceptions by occurrence and source. A context-only word remains
   readable without acquiring a speculative lemma, parse or NT link.
   Never apply one English gloss globally to the spelling ἢν (Genesis
   12:1 and 13:2 need different readings).

#### 4. Add roots as optional relationships

Separate inflection from derivation. A form such as εἶπον can belong to
λέγω through a reviewed form family. A compound such as ἐκβάλλω can point
to βάλλω as a related base while keeping its own meaning, counts and
learning state. If “root” means the dictionary headword, step 3 already
provides it.

Reuse the Greek derivation references in `scripts/generate/wordstudy.ts`
and `src/io/wordstudy.ts` where the source mapping is clear. Store each
relationship with type, target, source and confidence. Allow several
components and unknown origins. Reject self-links and cycles in derivation
chains. Resolve provisional source references to stable IDs in step 5.
Missing etymology never blocks a gloss, a verified match or release.

#### 5. Extend the existing shared Greek lexicon

Keep `lxx-crosswalk.mjs` and `combined-greek-lexicon.mjs` as one source
of decisions. Generate both lookup directions from the same membership
records. Do not build a second matcher in the UI.

| Record | Identity and behavior |
| --- | --- |
| Source member | Preserve IDs such as `lxx:noun\|ἀρχή` and `nt:G746:noun\|ἀρχή`. Record explicit token membership for mixed Strong’s buckets. |
| Lexeme | Retain existing shared IDs such as `nt:G746`. Give new identities stable IDs independent of book order or frequency. Keep old IDs as aliases on merges. Require disambiguation on splits. |
| Gloss or sense | Store lexeme, corpus, source, short gloss and optional sense or occurrence. Show GNT usage and LXX aids separately. Searching English can return several lexemes. English similarity cannot join them. |
| Occurrence | Store the edition-specific locator, lexical decision and analysis provenance. Count each occurrence once. Provide both per-work occurrence lists and small example lists. |

Require compatible lemma, POS and source evidence. Use reviewed families
or exact token subsets for exceptions. Accent folding is for discovery.
Keep τίς and τις distinct. A shared Strong’s number, related root or
translation is insufficient. For example, some G1519 tokens belong to ἐν.
Reversing the Strong’s lookup alone would send them to εἰς. Check the
reader’s MACULA revision against the generator pin since `src/io/sources.ts`
can fetch from upstream `main`. On a mismatch retain reading and suppress
unverified token links.

**First user-visible test.** From Genesis 1:1 tap ἀρχῇ, open ἀρχή, compare
LXX and NT glosses, reach John 1:1, and return to the original location.
Support the reverse journey. The current example lists are capped at
three, so use the occurrence index for a complete list. An LXX-only
word should get the same useful detail without an empty NT panel.

#### 6. Review exceptions, then regenerate affected outputs

Rank decisions by affected occurrences and spread across books. Group
by the reason a decision failed. Show a few diverse examples, competing
readings, candidate IDs and counts. Expand to individual passages only
where context changes the answer. Persist accepted, rejected and deferred
decisions with evidence and input revisions. Reopen them only if relevant
evidence changes. Keep large source files and repeated comparisons in
scripts. Send only compact exceptions for human or optional model review.

1. Fix missing or misleading glosses and broken token boundaries first.
2. Resolve frequent ambiguous identities using
   [the ranked report](lxx-unlinked-lemmas.json). PR 47 starts with πᾶς
   (1,108), οὗτος (762), ἀπό (733) and ὅς (704). These are potential
   improvements to links, not missing glosses. Reuse
   `lxx-reviewed-families.json` and `lxx-reviewed-occurrences.json`.
3. Accept genuinely LXX-only vocabulary as a valid result. Defer rare
   root questions or finer distinctions that do not affect reading.
   Keep unresolved spellings separate from unmatched identified lexemes.

### Reader parity after the shared data is available

| Priority | Current behavior through PR 47 | Implementation and acceptance test |
| --- | --- | --- |
| 1. Reading and word details | Original, Both and Gloss work. Tagged tokens have parsing text. Contextual entries are added in `VerseView.tsx`. LXX bypasses several detail controls. | Share one occurrence resolver across rendering, audit and search. In `DetailPanel.tsx` show gloss, lemma, readable features and sourced transliteration or definition when available. Distinguish contextual help and unknown grammar. Verify taps, keyboard selection and narrow screens. |
| 2. Study in either direction | `LxxNtSection.tsx` provides verified NT links. `GreekLexicon.tsx` can browse both corpora. Native LXX study and reverse token links are missing. | Extend `WordStudySection.tsx` with corpus tabs, per-book counts, related words, examples and all occurrences. Use actual contextual data for usage distributions. Repeating a default dictionary gloss is not sense-frequency evidence. Test whole families, mixed buckets and LXX-only entries. |
| 3. Search | `App.tsx` hides morphology search in LXX. Search currently distinguishes testaments. | Carry edition through `SearchPanel.tsx`, `src/search/morphology.ts`, loading and navigation. Map source parses to structured features, retaining alternatives. Test chapter, work and corpus searches by surface, lemma, gloss, morphology and verified ID. Return to the exact native verse suffix in Greek. |
| 4. Vocabulary and progress | LXX rendering omits known-word controls. `vocab.ts` uses language and lemma. Progress indexes cover GNT and Hebrew. | Connect `Reader.tsx`, `VerseView.tsx`, details and touch gestures to verified IDs. Add LXX progress shards via `scripts/generate/progress.ts` and `src/io/progress.ts`. Share known words only for unique mappings. Keep known forms edition-specific. Version `store.ts` and `backup.ts`, preserve unresolved legacy marks and test old backup import, export, restore and undo. Count eligible and unresolved words separately. |
| 5. Offline and scale | Opened books can be cached. `src/io/download.ts` omits LXX. Glossaries load eagerly and the lexicon browser loads all three files together. | Measure startup and cache sizes. Load shared summaries and per-work details on demand. Offer LXX downloads including analysis and lookup data. Test cold, cached, cancelled, offline and upgraded installs. Update `src/sw.ts` cache version for URL or shape changes and retain the previous-chapter fallback. |
| Later. Layout and syntax | Swete preserves headings and continuous verse text. The GNT has additional poetry and syntax data. | Use edition-specific line breaks and supported syntax only. Keep unsupported controls hidden. Neither should delay everyday reading. |

### First implementation checkpoint

Start with an **offline comparison report covering the entire manifest**.
Build it independently of the reader’s book picker. Include a work-by-work
status and one corpus-wide queue of unresolved forms and lexemes. Keep the
eight imported works in the run. Do not spend the first pass finishing
their remaining 2,399 gloss gaps in isolation.

- Compare the existing method, pooled form evidence, and direct Open LXX
  alignment plus pooled evidence on the same frozen words. Keep the eight
  worked examples for regression. Hold back Haggai, Ruth and Judith from
  rule tuning to test short prophetic, narrative and Greek-only material.
  Sample proposed matches as well as failures, including homographs.
- Record words recognized, usable analyses, dictionary and context-only
  glosses, unresolved chunks, false links in the checked sample, distinct
  decisions needing review, review minutes and model tokens if used per
  1,000 running words. Report missing inputs separately. Choose the
  simplest approach that reduces review without degrading checked accuracy.
  Keep any unreliable rule as a suggestion only.

#### Checkpoint 1 findings (2026-12-28)

Implemented the 59-entry build manifest (`src/io/lxxManifest.ts`), unblocked all
three parser-blocked works (`028` Odes, `048` Isaiah, `052` Letter of Jeremiah),
and ran the offline parallel corpus comparison (`npm run report:lxx-corpus`,
output in [lxx-corpus-report.json](lxx-corpus-report.json)). All 55 available
Swete TEI files (1,137 chapters, 29,292 verses, 586,305 recognized running
words) parsed cleanly with zero errors; byte-identical determinism was verified
across `--concurrency 1` and `--concurrency 6`.

Pinned inputs: Swete `eb81494731fd632f582c4b94634127bdbd596b43`, OpenScriptorium
`c91f6b1e8fb3ba37df701e6ae31f675ace71a2b2`, TBESG
`5de0a47f35f0fc13dfe1430d104e5db8a4285f9c`.

**Full-LXX coverage remains unknown** because four source-blocked entries lack
pinned transcriptions (`swete:030` Ecclesiastes, `swete:judges-b`,
`swete:tobit-s`, `swete:enoch`).

| Measured subset | Works | Recognized words | Baseline glossed | Pooled glossed | Pooled gain |
| --- | ---: | ---: | ---: | ---: | ---: |
| Released baseline | 8 | 102,121 | 99,722 (97.65%) | 99,940 (97.86%) | +218 (+0.21 pp) |
| Validation holdback (Ruth, Judith, Haggai) | 3 | 12,047 | 11,118 (92.29%) | 11,209 (93.04%) | +91 (+0.75 pp) |
| All available Swete works | 55 | 586,305 | 534,878 (91.23%) | 541,618 (92.38%) | +6,740 (+1.15 pp) |

Pooled form evidence was trained strictly on non-holdback Rahlfs seeds and
withholds disputed homographs (such as `ἕως` and `ἢν`). Largest single-work
automatic gain: Judges (Alexandrinus) `008` rose from 77.4% to 86.2%.

**Corpus-wide review queues after pooled recovery:**
- **Missing dictionary glosses (already tagged):** 2,671 `lemma|pos` types
  (6,603 occurrences), led by `propernoun|ἰησοῦσ` (263 occ / 19 works),
  `adverb|ποτέ` (116 occ / 28 works), `propernoun|ἀντίοχοσ` (62),
  `propernoun|κῦροσ` (57), `propernoun|δαρεῖοσ` (55), `propernoun|μαρδοχαῖοσ` (55).
- **Unresolved recognized forms:** 19,311 forms (38,084 occurrences), led by
  indeclinable accented names (`Σαοὺλ` 352, `Σαλωμών` 299, `Δανιὴλ` 221,
  `Ἰωναθὰν` 183, `Ἰωὰβ` 146) and recurring OCR truncations (`κα` 250, `τῆ` 211).
- **Unrecognized Greek-containing chunks:** 478 distinct chunks (533
  occurrences), led by mixed-script Latin capitals (`Aἴγυπτον` 21 across
  punctuation variants, `’lσραὴλ` 5, `ΚAI` 3, `‘Yμεῖς` 3, `Nεφθαλεὶ` 3) and
  fused elisions (`μετ’αὐτοῦ` 5).

**Next reproducible step:** Benchmark direct Open LXX alignment alongside
pooled evidence, add high-frequency missing editorial glosses from the top of
`queues.missingDictionaryGlosses`, and batch-review recurring mixed-script OCR
patterns from `queues.unrecognizedChunks`.

#### Batches 4–9 progress (2026-12-28)

1. **Full accessible LXX in the reader (PR #53, PR #57):** Staged all 55
   available First1KGreek Swete works plus CC0-1.0 Swete transcriptions of
   **Ecclesiastes (`030`)** and **Tobit (Sinaiticus, `022`)** exported from
   Open LXX (`gsb.sqlite.gz`, updated `2026-12-11`, SHA-256
   `2ff945f5bd5a7e1982d7539eaefce8579e60e89ade10c0a97b26183376c50895`). All
   **57 of 59** manifest entries are now accessible in the reader (8 `released`,
   49 `staged`), with a single deduplicated `src/io/lxx-glosses/corpus.json`
   and chapterless reference formatting for Letter of Jeremiah.
2. **Corpus editorial glosses & CC0 Open LXX fallback (PR #54, PR #55, Batch 9):**
   Added 104 high-frequency editorial glosses, 18 unambiguous reviewed forms,
   18,487 verified CC0 Open LXX fallback analyses (98.4%–99.0% exact lemma
   agreement on the four reviewed minor prophets), and 6,452 CC0 default
   dictionary glosses behind TBESG and editorial overrides.
3. **Reader parity — LXX search & offline downloads (PR #56):** Enabled
   morphology/lemma/gloss/Strong's search across all accessible LXX works
   (with alternative-parse matching and native verse-suffix navigation),
   included all accessible LXX books in `downloadAllScripture`, and fixed
   mobile `.header` wrapping and `BookPicker` scroll reset.

| Measured subset | Works | Recognized words | Glossed | Tagged |
| --- | ---: | ---: | ---: | ---: |
| Released baseline | 8 | 102,121 | 100,812 (98.72%) | 99,987 (97.91%) |
| Validation holdback (Ruth, Judith, Haggai) | 3 | 12,047 | 11,666 (96.84%) | 11,690 (97.04%) |
| **All accessible Swete works** | **57** | **598,052** | **578,660+ (~96.76%)** | **578,444 (96.72%)** |

**Remaining gaps to 100% full-LXX coverage:**
- **Source-blocked (2 of 59):** `swete:judges-b` (Judges Vaticanus) and
  `swete:enoch` (Enoch Greek fragments) still lack licensed Swete transcriptions.
  Full-LXX coverage therefore remains labeled `unknown` until both are acquired.
- **Unresolved forms & OCR chunks:** 18,112 untagged occurrences (11,124 forms)
  and 311 mixed-script/fused Greek chunks (323 occurrences) across the 57
  accessible works (tracked in [lxx-corpus-report.json](lxx-corpus-report.json)).

#### Batches 10–13 progress (2026-12-28)

1. **OCR homoglyph & leading-marker normalization (PR #59):** Extended
   `lxxWordParts` in `src/io/lxxMorphology.ts` and `lxxOpeningText` in
   `src/io/lxx.ts` to normalize Latin OCR homoglyphs (`A/B/E/H/I/K/M/N/O/P/T/X/Y/Z/o/l`)
   and preserve glued parenthetical verse markers and Roman chapter numerals in
   `before` without altering raw Swete text, fingerprints, or printed spans.
   Reduced unrecognized Greek-containing chunks from 481 types (536 occ) to 311
   types (323 occ).
2. **Word details attribution & bidirectional word study (PR #60):** Generated
   `src/io/lxx-glosses/sources.json` for exact per-gloss source attribution
   (`GNT Reader`, `STEPBible.org / Tyndale House`, `Open LXX (CC0)`), added
   native LXX word study (`src/ui/LxxWordStudySection.tsx`) with per-work bars
   and clickable LXX passages, and added reverse GNT -> Septuagint links
   (`src/ui/GntLxxSection.tsx`).
3. **LXX vocabulary marking parity (PR #61):** Connected `src/ui/vocab.ts`,
   `VerseView.tsx`, `DetailPanel.tsx`, and `KnownWordsModal.tsx` to known-word
   controls for annotated LXX tokens—sharing known lexemes with GNT only for
   verified unique crosswalk matches (`grc|<ntLemma>`) while keeping LXX-only
   lexemes (`lxx|<pos>|<lemma>`) and all LXX parses edition-specific.
4. **Cache revision bump & corpus coverage (Batch 13):** Bumped
   `LXX_TOKENIZATION_REVISION` to `'lxx-corpus-1'` (retaining `'gloss-review-3'`
   as an offline fallback in `src/io/sources.ts`) and `CORPUS_CACHE` to
   `'corpus-v8'` in `src/sw.ts` so browsers refresh stale cached chapters and
   morphology files; added 13 high-frequency unambiguous reviewed forms and 28
   editorial glosses (bringing Genesis, Psalms, Obadiah, Jonah, Nahum, Habakkuk,
   Zephaniah, Malachi, Jeremiah, and Baruch to 100.0% glossed among annotated
   words, and all 57 accessible works to **579,614 / 598,265 = 96.88%** glossed).

| Measured subset (Batch 13) | Works | Recognized words | Glossed |
| --- | ---: | ---: | ---: |
| Released baseline | 8 | 102,143 | 100,834 (98.72%) |
| Validation holdback (Ruth, Judith, Haggai) | 3 | 12,053 | 11,689 (96.98%) |
| **All accessible Swete works** | **57** | **598,265** | **579,614 (96.88%)** |
### Measuring completion

Publish per-work counts and corpus totals for each run. Keep partial
releases available to learners while labeling the scope of each result.

1. **Text.** Check every expected work, witness and native division
   against the edition. Report missing or malformed divisions and
   unresolved Greek chunks. Separate headings and editorial apparatus
   from running text. Preserve headings that contain biblical text and
   account for their words explicitly. Missing source material blocks
   full coverage even if all imported words have glosses.
2. **Glosses.** Count each running word once. Divide the sum of words
   with a usable dictionary or contextual gloss by the sum of all
   running words. Include unparsed words in the denominator. Never
   average book percentages. A conventional name rendering can count,
   but a blank, placeholder or repetition of the Greek cannot. Until
   all texts and boundaries are accounted for, label this percentage
   with its measured subset and report full-LXX coverage as unknown.
   Claim 100% only when every work passes and no words are missing.
3. **Learning features.** Report usable lemmas, parses, distinct lexemes,
   verified shared identities and feature availability separately for
   each work. Test the reader against every work, including Greek-only
   material. A contextual gloss may help a learner without proving a
   parse. An LXX-only lexeme is a valid dictionary entry. Neither an
   etymology nor an NT link is required for gloss completion.

**Existing commands for a future implementation session** (Node 22, from
the repository root). These operate on registered works. The proposed
corpus-wide staging and comparison do not exist yet.

```sh
npm ci
npm run generate:lxx
npm run generate:lxx-glosses
npm run generate:lxx-crosswalk
# Requires the audit script introduced in PR 47
node --import tsx scripts/generate/audit-lxx-glosses.ts --review
node --import tsx --test scripts/generate/lxx-glosses.test.mjs scripts/generate/lxx-crosswalk.test.mjs
npm run typecheck && npm run lint && npm test && npm run build
```

Repeat generation from the same inputs and require byte-identical outputs
regardless of worker order. Compare released IDs, counts and aliases before
and after. Use `.github/workflows/lxx-glosses-check.yml` for pinned mirrors
and the Chromium smoke test. Include Greek–Hebrew switching, offline
reopening, vocabulary backup and both directions of the lexeme journey.
Record source revisions, remaining exceptions and the next reproducible
step here. Keep decisions in versioned files so the next session can
resume from the repository alone.

## Historical import notes

The following audits describe individual stages. Use the snapshot table
above for comparisons across branches and the inventory for source details.

Baruch is the first additional work in the reader. The pinned [Swete TEI
work 050](https://github.com/OpenGreekAndLatin/First1KGreek/tree/eb81494731fd632f582c4b94634127bdbd596b43/data/tlg0527/tlg050)
and [OpenScriptorium morphology](https://github.com/OpenScriptorium/lxx-morph/tree/c91f6b1e8fb3ba37df701e6ae31f675ace71a2b2/db/seeds/lxx_morph)
support all five native chapters and 141 numbered verses. The reader indexes
the work as `tlg0527.tlg050.1st1K-grc1`, using 1050 as its internal book
number. Switching to Hebrew opens the Hebrew book picker. The display renders
the opening mixed-script small caps as Καὶ and retains the underlying source
verse for fingerprints. Baruch’s imported counts are:

| Metric | Before | After |
| --- | ---: | ---: |
| Numbered Swete verses | 0 | 141 |
| Greek word occurrences | 0 | 2,590 |
| Annotated occurrences | 0 | 2,282 (88.1%) |
| Occurrences with dictionary glosses | 0 | 2,127 (82.1%) |
| Occurrences linked to Greek NT | 0 | 1,938 (74.8%) |
| Distinct linked NT lexemes in Baruch | 0 | 313 |
| Distinct linked NT lexemes across supported works | 1,693 | 1,705 |

Genesis, Psalms, and Jeremiah retain their existing totals. Twelve NT-only
entries gain a verified Swete attestation. Their original NT source IDs
resolve through the new shared rows’ source membership.

## Jonah (041)

The reader exposes all 48 numbered verses of
[First1KGreek Swete Jonah](https://github.com/OpenGreekAndLatin/First1KGreek/blob/eb81494731fd632f582c4b94634127bdbd596b43/data/tlg0527/tlg041/tlg0527.tlg041.1st1K-grc1.xml)
(CTS `tlg0527.tlg041.1st1K-grc1`, Harvard College Library and TEI contributors,
CC BY-SA 4.0). The four chapters have 16, 11, 10, and 11 verses respectively.
The chapter openings in the
[pinned MACULA WLC files](https://github.com/Clear-Bible/macula-hebrew/tree/47db250bd55d0d8577f2a94fba114ef16c35b23c/WLC/lowfat)
are the first commission, the great fish, the second commission, and Jonah’s
distress. Map the openings directly in both directions. The fish remains at
2:1 in both Swete and WLC, where some English editions number it 1:17.

The [1905 Swete volume III facsimile, pp. 48–52](https://dir.sermon-online.com/greek/HenryBarclaySwete/Greek-The_Old_Testament_In_Greek_According_To_The_Septuagint_Part_3_1907.pdf#page=36)
confirms the chapter boundaries and three transcription slips corrected for
display and alignment. At 1:7 read εἶπεν, at 2:5 read ναὸν, and at 4:5 read
σκιᾷ. Verse fingerprints use the underlying pinned TEI text. Retain the
printed Ἰωνᾶν at 2:1, which the TEI wraps in a deletion element, and the
source spellings in the running text, including συνκαίοντι at 4:8.

Morphology comes from the pinned
[Jonah seed](https://github.com/OpenScriptorium/lxx-morph/blob/c91f6b1e8fb3ba37df701e6ae31f675ace71a2b2/db/seeds/lxx_morph/jonah.json)
by Seth Kushniryk, derived from the Rahlfs Septuagint (Eliran Wong digital
edition), [CC BY 4.0](https://github.com/OpenScriptorium/lxx-morph/blob/c91f6b1e8fb3ba37df701e6ae31f675ace71a2b2/LICENSE-DATA).
The correction file records reviewed Swete forms and reasons, including the
accented names, elided prepositions, different inflections, and contextually
wrong Rahlfs-derived analyses such as the tense of ἀπολώμεθα. Glosses use the
pinned STEPBible TBESG subset (CC BY 4.0), plus GNT Reader glosses identified
in the word panel. The 12 new editorial headword/POS glosses also cover four
previously unglossed occurrences each in Genesis and Jeremiah.

| Metric | Automatic before print corrections | After review |
| --- | ---: | ---: |
| Greek word occurrences | 1,079 | 1,079 |
| Words with morphology | 993 (92.0%) | 1,079 (100%) |
| Words with a gloss | 980 (90.8%) | 1,079 (100%) |
| Gloss coverage among annotated words | 980 / 993 (98.7%) | 1,079 / 1,079 (100%) |
| Words with a verified Greek NT link | 832 (77.1%) | 898 (83.2%) |
| Distinct verified NT lexemes in Jonah | 183 | 196 |
| Distinct shared entries across the reader | 1,715 | 1,719 |

The printed readings alone raise automatic morphology to 997/1,079 (92.4%).
The prior main branch had 1,705 shared entries. Jonah adds 14, preserves all
prior shared IDs, and keeps promoted NT source IDs resolvable through the
new shared rows. The 20 Swete occurrences of Ἰωνᾶς now link to nine verified
tokens in Matthew and Luke, using TBESG G2495H (H3124) and the actual NT
inflections and references. The name John in the wider TBESG family is
separate. Ἰόππη links to ten reviewed tokens in Acts via G2445 (H3305).
Νινευή is the city. The NT demonym Νινευίτης has a separate identity.

### Gloss and verse display follow-up

The pinned TEI starts Jonah 1:2 with the modifier-letter apostrophe ʼ.
The word splitter now keeps it as punctuation and transfers the existing
OpenScriptorium analysis of Ἀνάστηθι, an aorist active second-person
singular imperative of ἀνίστημι. The same tokenizer fix recovers the
opening article in Jeremiah 51:16. Both preserve the original verse
fingerprints. The reader suppresses a leading plain or superscript
number when it repeats that verse's structural label, as in Jonah 2:5,
2:8, and 2:10. The native references remain the structural labels.

The 14 new editorial entries were reviewed against the pinned Swete
passages, with TBESG checked for existing dictionary coverage. Genesis
includes Αἰθιοπία (Cush, 2:13), Βουνός (Mound, 31:47–48), Εἶδος
(Appearance, in the name at 32:30–31), and κάνεον (basket, 40:16–18).
Psalms includes Τάνις (Tanis, 77:12, 43) and δεκάχορδος (ten-stringed,
32:2 and 143:9). Jeremiah includes Μέμφις (Memphis, 26:14, 19),
συριγμός (hissing, 19:8) and χειροπέδη (shackle, 47:1, 4).
Baruch includes ἐξευρίσκω (to find out, 3:32, 37). These are original
editorial glosses. The pinned text, morphology and TBESG attribution
remains in the [source notes](../data-sources-and-licenses.md).

| Work | Glossed occurrences before → after | Annotated / all words after | Linked occurrences after | Verified NT lexemes |
| --- | ---: | ---: | ---: | ---: |
| Genesis | 25,382 → 25,395 | 25,579 / 32,154 | 21,271 | 941 |
| Psalms | 29,308 → 29,321 | 29,561 / 34,231 | 25,053 | 1,140 |
| Jonah | 1,079 → 1,080 | 1,080 / 1,080 | 898 | 196 |
| Jeremiah | 25,138 → 25,149 | 25,325 / 28,769 | 21,057 | 1,074 |
| Baruch | 2,250 → 2,252 | 2,282 / 2,590 | 1,938 | 313 |

The [machine-readable report](lxx-crosswalk-coverage.json) includes
ambiguous, unmatched, and low-confidence counts by occurrence and
lemma/POS type. The newly represented Jonah imperative remains in the
existing ambiguous NT identity bucket for ἀνίστημι. The Jeremiah article
inherits the existing verified article link. The combined lexicon still
has 1,719 shared entries.

### Remaining Jonah NT-link gaps

There are 129 words with unresolved identity and 53 with no verified NT
match. The highest-frequency candidates were checked against the pinned
TBESG and MACULA data.

| Jonah lemma | Occurrences | Finding |
| --- | ---: | --- |
| ἀπό | 12 | G575 has 644 MACULA prepositions and one adverb-tagged token. Review the outlier and actual elided forms before enabling the bucket. |
| μέγας | 12 | MACULA uses three buckets, including adjectival μείζων and adverbial μεῖζον. Audit the positive/adjectival family and its POS boundary. |
| ὅς | 9 | G3739 includes 1,407 pronoun-tagged tokens and one determiner-tagged token. Review that occurrence and multiword usages. |
| Νινευή | 9 | The city has no NT lemma match. Keep the demonym separate. |
| τίς | 7 | MACULA mixes interrogative and indefinite morphology across G5101 and G5100. Review case forms and accented versus enclitic readings at the token level. |
| οὗτος | 6 | MACULA uses G3778 and 12 additional inflected Strong’s buckets. Verify all members before combining totals. |
| πορεύομαι | 5 | MACULA uses πορεύομαι under G4198, while TBESG heads the entry πορεύω. Review voice and forms as a family. |
| προστάσσω | 5 | MACULA places six occurrences in G4367 and one in G4384, which TBESG assigns to προτάσσω. Investigate the outlier before linking. |
| ἀπόλλυμι, ὑπέρ, τρεῖς | 4 each | TBESG uses ἀπολλύω for G622. MACULA splits ὑπέρ between preposition and adverb tags. The τρεῖς candidate uses adjective in TBESG and MACULA, versus numeral in Swete. |
| Θαρσείς, κολοκύνθη | 4 each | There is no verified NT counterpart for the place or plant. |

## Nahum (042)

The reader imports all 48 numbered verses (15, 14, and 19 by chapter) of
[First1KGreek Swete Nahum](https://github.com/OpenGreekAndLatin/First1KGreek/blob/eb81494731fd632f582c4b94634127bdbd596b43/data/tlg0527/tlg042/tlg0527.tlg042.1st1K-grc1.xml),
CTS `tlg0527.tlg042.1st1K-grc1`. The Harvard College Library TEI credits
Digital Divide Data and the other contributors listed in the header. The
transcription and the displayed text are CC BY-SA 4.0. Morphology adapts
[Seth Kushniryk’s OpenScriptorium Nahum seed](https://github.com/OpenScriptorium/lxx-morph/blob/c91f6b1e8fb3ba37df701e6ae31f675ace71a2b2/db/seeds/lxx_morph/nahum.json),
derived from the Rahlfs Septuagint (Eliran Wong digital edition), under
[CC BY 4.0](https://github.com/OpenScriptorium/lxx-morph/blob/c91f6b1e8fb3ba37df701e6ae31f675ace71a2b2/LICENSE-DATA).
The generated analyses indicate reviews, and the glosses credit the pinned
STEPBible TBESG subset (CC BY 4.0) or GNT Reader in the word panel.

[Printed Swete, vol. III, pp. 53–57](https://dir.sermon-online.com/greek/HenryBarclaySwete/Greek-The_Old_Testament_In_Greek_According_To_The_Septuagint_Part_3_1907.pdf#page=38)
reads ΛΗΜΜΑ at 1:1. The reader displays Λῆμμα and keeps the underlying
`ΑΗΜΜA` for the verse fingerprint. The print also confirms display
corrections at 1:6, 1:15, 2:7, 2:9, 2:11, 3:1, 3:8, 3:9, 3:11 and 3:12.
The two mixed-script words at 1:1 and 3:9 explain the increase from 929
recognized Greek word occurrences to 931 after display corrections.
The pinned text and seed have SHA-256 fingerprints
`b0c232fefdbfd9e33862157e20f12137ae50227556fa01668561cfb5864a8359` and
`c7f807601d0e3f96324a2d3722d87d18abae71bd877ef5c1ef70cb002f64d817`,
respectively. Per-verse fingerprints use the underlying TEI text.

The pinned [MACULA WLC Lowfat files](https://github.com/Clear-Bible/macula-hebrew/tree/47db250bd55d0d8577f2a94fba114ef16c35b23c/WLC/lowfat)
have 14, 14, and 19 verses. Chapters 1 and 3 start with the oracle title
and the bloody-city lament, respectively, in both editions. Hebrew 2:1
opens with the messenger, Swete 1:15, and ends with the clause Swete
prints separately at 2:1. The edition switch from Hebrew chapter 2 anchors
at Swete 1:15. From Swete chapter 2 it anchors at Hebrew 2:1, the verse
containing the matching closing clause. Both texts begin 2:2 with the
one who comes up against the city. The picker handles unavailable mappings.

Automatic morphology left 2:1 and 2:7 unaligned. The two perfect verbs
at 2:1 occur at the tail of the seed’s 2:1. Swete’s πόλεων at 2:7
differs from the seed’s ποταμῶν, and the TEI’s διέπεσεθ is a transcription
slip for printed διέπεσεν. The reviewed analyses use Swete’s actual words.
Other reviews cover elision, divergent inflections, proper names, and
rare vocabulary. The 18 editorial entries include λῆμμα (“oracle”),
Ἐλκεσαῖος (“Elkoshite”), and Ἄμμων (“Amon”, the river city in 3:8).
They also supply glosses for four previously unglossed words in Psalms
and three in Jeremiah.

| Metric | Automatic, before print corrections | Reviewed |
| --- | ---: | ---: |
| Numbered Swete verses | 48 | 48 |
| Verses with morphology | 46 | 48 |
| Greek word occurrences | 929 | 931 |
| Morphology, occurrences | 856 (92.1%) | 931 (100%) |
| Morphology, lemma/POS types | 333 | 365 |
| Glosses, occurrences | 844 (90.9%) | 931 (100%) |
| Glosses, lemma/POS types | 321 | 365 |
| Verified NT links, occurrences | 704 (75.8%) | 749 (80.5%) |
| Verified NT links, lemma/POS types | 219 | 233 |
| Ambiguous NT identity, occurrences / types | 89 / 54 | 105 / 62 |
| Unmatched NT identity, occurrences / types | 63 / 60 | 77 / 70 |
| Low-confidence analysis, occurrences / types | 0 / 0 | 0 / 0 |
| Distinct shared entries across the reader | 1,735 | 1,738 |

Print corrections alone yield 874/931 annotated words (93.9%). The
combined lexicon on main had 1,719 shared entries before adding Nahum.
The larger ambiguous and unmatched totals include newly parsed words.

The G2097 review checks all 54 MACULA inflections under εὐαγγελίζω
against the TBESG εὐαγγελίζομαι headword, including Romans 10:15.
The Ἰσραήλ review pins 67 proper-name tokens (G2474, H3478). Revelation
21:12 carries a common-noun tag in MACULA and remains outside that verified
subset. Ναούμ in Luke 3:25 names another person, and the NT demonym
Νινευίτης has a different identity from the city Νινευή. Ἰούδα and
Ἰακώβ remain unlinked pending review of the proper-name buckets. The
largest unresolved groups are πᾶς (12), ὡς (11), ἀπό (7), and τίς (5),
where the independent POS or identity checks do not verify the full
buckets. See the [coverage report](lxx-crosswalk-coverage.json) and
[unlinked lemmas](lxx-unlinked-lemmas.json) for the complete counts.

## Habakkuk (043)

Import all 56 verses (17, 20, 19) from the pinned
[First1KGreek TEI](https://github.com/OpenGreekAndLatin/First1KGreek/blob/eb81494731fd632f582c4b94634127bdbd596b43/data/tlg0527/tlg043/tlg0527.tlg043.1st1K-grc1.xml)
(`tlg0527.tlg043.1st1K-grc1`, Harvard College Library and contributors,
CC BY-SA 4.0). The shared importer adapts the pinned
[OpenScriptorium Habakkuk seed](https://github.com/OpenScriptorium/lxx-morph/blob/c91f6b1e8fb3ba37df701e6ae31f675ace71a2b2/db/seeds/lxx_morph/habakkuk.json)
(Seth Kushniryk, Rahlfs via Eliran Wong, CC BY 4.0). The input SHA-256
hashes are `41d53a9ba5343d4b6a1659f0b30574690343d7d88b2893355f931c57c53aa3de`
and `b9152de8edb5bd52f16d6b4c307c034f57fa92540a5b80bd43c3a779740827de`.
Raw per-verse fingerprints keep using the pinned TEI.

[Printed Swete III, pp. 58–63](https://dir.sermon-online.com/greek/HenryBarclaySwete/Greek-The_Old_Testament_In_Greek_According_To_The_Septuagint_Part_3_1907.pdf#page=41)
confirms the opening ΤΟ, rendered Τὸ after the TEI's mixed-script Τ0.
Corrections also restore clearly printed forms and remove duplicate
numbers within 3:6 and 3:11 from display. Chapter 3 retains the title at
3:1 and the musical marker διάψαλμα, including the occurrence at 3:10
in the pinned TEI. The Greek display uses existing continuous verse
layout. The TEI puts κατὰ πόδας αὐτοῦ at the start of 3:6, while print
ends 3:5 with it. The reader keeps the pinned TEI division. The bracket
audit found no marked Greek word chunks. The three chapter openings
match the [pinned MACULA WLC](https://github.com/Clear-Bible/macula-hebrew/tree/47db250bd55d0d8577f2a94fba114ef16c35b23c/WLC/lowfat)
by passage, with the oracle title, the watch post, and the prayer.

| Metric | Automatic | Reviewed |
| --- | ---: | ---: |
| Verses with morphology | 54 / 56 | 56 / 56 |
| Recognized Greek words | 1,088 | 1,091 |
| Morphology, words / lemma-POS types | 998 / 380 | 1,087 / 407 |
| Glosses, words | 989 | 1,084 |
| Verified NT links, words / lemma-POS types | 826 / 271 | 887 / 286 |
| Ambiguous NT identity, words / types | 112 / 54 | 127 / 60 |
| Unmatched NT identity, words / types | 57 / 53 | 70 / 59 |
| Low-confidence morphology, words / types | 3 / 2 | 3 / 2 |

The two unaligned verses were 1:3 and 3:5. At 1:3 the printed spellings
recover automatic transfer, with four reviewed tags for the reordering
and enclitic accent at the opening. At 3:5 Swete reads εἰς πεδία
and separates κατὰ πόδας αὐτοῦ from that TEI verse. The reviewed tags
preserve the Swete words and their syntax. Add 13 editorial glosses
under the existing GNT Reader credit, including Habakkuk, Teman,
Paran, and Midian. Their reuse supplies a handful of glosses in
already supported books. The Greek NT crosswalk links πίστις in
2:4 to verified occurrences, including Romans 1:17 in the pinned
MACULA text. The shared lexicon grows from 1,741 to 1,761 entries.

The reading κατοιόμενος at 2:5, the case of πορείας αἰωνίας at
3:6, and the tense of ἐπιβιβᾶς at 3:15 remain unannotated.
The [coverage report](lxx-crosswalk-coverage.json) and
[unlinked lemmas](lxx-unlinked-lemmas.json) record the other gaps.

## Zephaniah (044)

Import all 51 native verse divisions (18, 14, 19) from the
[First1KGreek TEI](https://github.com/OpenGreekAndLatin/First1KGreek/blob/eb81494731fd632f582c4b94634127bdbd596b43/data/tlg0527/tlg044/tlg0527.tlg044.1st1K-grc1.xml)
(`tlg0527.tlg044.1st1K-grc1`, Harvard College Library and contributors,
CC BY-SA 4.0). The importer adapts the
[OpenScriptorium Zephaniah seed](https://github.com/OpenScriptorium/lxx-morph/blob/c91f6b1e8fb3ba37df701e6ae31f675ace71a2b2/db/seeds/lxx_morph/zephaniah.json)
(Seth Kushniryk, Rahlfs via Eliran Wong, CC BY 4.0). The SHA-256s of
the TEI and seed are
`c80657e88e5c59c466bf8c301b9b9442a5277762e9a0dbbf987c75e52465cbf1`
and `56c9b5d8f351e938b4568e13acb2993fbaff1319852d8648af1ee66e870a216b`.
Gloss and crosswalk pins are TBESG `5de0a47f35f0fc13dfe1430d104e5db8a4285f9c`
and MACULA Greek/SBLGNT `8423afe47b9e8f24b7772e808af45c7159a6fe7e`
(see [data sources and licenses](../data-sources-and-licenses.md)).

[Printed Swete III, pp. 64–69](https://dir.sermon-online.com/greek/HenryBarclaySwete/Greek-The_Old_Testament_In_Greek_According_To_The_Septuagint_Part_3_1907.pdf#page=44)
confirms the opening ΛΟΓΟΣ, displayed as Λόγος, and supports the
typographical and transcription corrections at 3:1–2, 3:11, and
3:14. The reader omits alternate verse numbers transcribed in the
running text at 3:1–2. The pinned TEI combines the printed 3:12 and
3:13 into a single 3:12 division. The text and verse order are
retained, while display shows one verse label and removes the embedded
superscript 13. The fingerprints use the raw TEI verse text before
display correction. The bracket audit found zero marked words. Elided
forms use the shared tokenizer.

Against the [pinned MACULA WLC](https://github.com/Clear-Bible/macula-hebrew/tree/47db250bd55d0d8577f2a94fba114ef16c35b23c/WLC/lowfat),
both directions use chapter starts 1:1 and 2:1. Swete 3:1 opens with
the description of Nineveh in WLC 2:15. WLC 3:1 opens with the woe
found in Swete 3:2, whose following clause corresponds to WLC 3:2.
At the other split, WLC 3:12 and 3:13 are in one pinned Greek division.
Edition switching uses the reviewed chapter-opening anchors. The
existing picker handles chapter openings without a verified mapping.

| Metric | Automatic | Reviewed |
| --- | ---: | ---: |
| Verses with morphology | 48 / 51 | 51 / 51 |
| Recognized Greek words | 1,222 | 1,223 |
| Morphology, occurrences / lemma-POS types | 1,090 / 329 | 1,223 / 375 |
| Glosses, occurrences / types | 1,078 / 318 | 1,223 / 375 |
| Verified NT links, occurrences / types | 910 / 217 | 1,005 / 242 |
| Ambiguous NT identity, occurrences / types | 105 / 50 | 125 / 60 |
| Unmatched NT identity, occurrences / types | 71 / 59 | 93 / 74 |
| Low-confidence morphology, occurrences / types | 4 / 3 | 0 / 0 |

The automatic run uses the current parser and pre-review editorial
glosses. The older readiness probe reported 88.0%, while this baseline
transfers 89.2%. The three initially unaligned verses were 1:2 (Swete
omits Rahlfs’s πάντα), 3:2 (Swete includes the woe and reads παιδίαν,
an alternate spelling of παιδείαν here), and 3:10 (Swete includes
προσδέξομαι ἐν διεσπαρμένοις μου). The review also covers proper
names, the combined 3:12, and all four low-confidence occurrences.

There are 19 new accented lemma/POS glosses credited to GNT Reader.
Swete’s running text and the WLC identify the names, and the printed
context supplies the sense of rare forms such as θιμωνιά. Application
of these entries also supplies four previously missing gloss occurrences
in Psalms and Jeremiah. λόγος at 1:1 opens verified MACULA occurrences
including Matthew 5:32. Ambiguous types such as Jerusalem and unmatched
types such as the toponym Judah retain their glosses. See the
[coverage report](lxx-crosswalk-coverage.json) and
[unlinked lemmas](lxx-unlinked-lemmas.json) for the full counts.
The combined lexicon grows from 1,761 to 1,766 shared entries. The five
new shared records retain the previous NT source IDs as members of
their verified Strong’s entries. Reading and study storage keys are
unchanged.

## Gloss review of the eight supported books

The inventory counts running-text chunks recognized by the shared Swete
tokenizer. It checks the pinned raw verse fingerprint and the same
generated dictionary keys used by the reader. Low-confidence tags
counted as unglossed in the baseline. Text outside the tokenizer is
reported in a separate column so OCR artifacts do not inflate coverage.

| Book | Recognized words | Glossed before | Glossed after | Missing morphology | Unrecognized Greek-containing chunks |
| --- | ---: | ---: | ---: | ---: | ---: |
| Genesis | 32,192 | 25,972 | 28,588 | 3,604 | 31 |
| Psalms | 34,231 | 29,795 | 31,849 | 2,382 | 9 |
| Jonah | 1,080 | 1,080 | 1,080 | 0 | 0 |
| Nahum | 931 | 931 | 931 | 0 | 0 |
| Habakkuk | 1,091 | 1,084 | 1,090 | 1 | 0 |
| Zephaniah | 1,223 | 1,223 | 1,223 | 0 | 0 |
| Jeremiah | 28,769 | 25,592 | 26,844 | 1,925 | 12 |
| Baruch | 2,590 | 2,282 | 2,422 | 168 | 0 |
| Total | 102,107 | 87,959 | 94,027 | 8,080 | 52 |

Every word with a morphology tag now has a representative gloss. The
review resolved the 399 previously missing dictionary gloss occurrences
and reviewed all 220 low-confidence analyses against their Swete
clauses. For example, ἔκχεον is tagged as a command to pour out, and
the tense is left open. In Genesis 44:4, the theft of the cup identifies
ἐκλέψατε under κλέπτω. Editorial glosses use accented lemma and part of
speech and appear with the GNT Reader credit. Rare senses were checked
against the Swete context, the pinned TBESG, and select references in
[NETS](https://ccat.sas.upenn.edu/nets/edition/) and
[Hiebert's discussion of the Genesis loanword ἄχει](https://septuaginta.uni-goettingen.de/static/ioscs/pdf/volumes/bioscs37.pdf#page=87).

For missing morphology, the generator recovers the middle word of a
unique, accent-matched five-word span in the seed. The span must occur
once in the pinned book and the recovered tag must clear the existing
confidence check. Explicit reviewed forms fill remaining occurrences of
articles, common particles and prepositions, personal pronouns, and
unambiguous names. Existing alignments and occurrence-level decisions
take precedence. The updates leave reader references and known-word
keys in their existing formats. Cached chapters from the previous
revision remain available offline.

The remaining 8,080 recognized words need morphology before they can
receive glosses. Habakkuk 2:5 still has the unresolved printed
κατοιόμενος. At 3:6, πορείας and αἰωνίας receive glosses with both
supported case/number readings, and 3:15 receives a gloss for ἐπιβιβᾶς
with the tense left open. See
[printed Swete III, pp. 59–62](https://dir.sermon-online.com/greek/HenryBarclaySwete/Greek-The_Old_Testament_In_Greek_According_To_The_Septuagint_Part_3_1907.pdf#page=41).
The 52 unrecognized chunks include mixed scripts and missing spacing
between adjacent words. Keep source references and inspect print before
correcting them. The existing NT crosswalk adds 16 shared entries,
bringing the total to 1,782.

Run `node --import tsx scripts/generate/audit-lxx-glosses.ts` for a TSV
of every remaining occurrence, including verse, position, reason and
nearby Greek. Pass work IDs such as `001 027 049` to focus the inventory.
Genesis, Psalms, and Jeremiah account for nearly all remaining
recognized gaps.

### Follow-up on the remaining words

The next pass added 3,279 glossed occurrences and corrected 14 mixed-script
or fused chunks against printed Swete I, pp. 20 and 26, and III,
pp. 232–233 and 244–245. It retains the pinned raw-text fingerprints,
chapter labels and verse suffixes. The recognized-word denominator grew
by 16 because two formerly fused chunks contain two words each.

The importer can now recover a missing analysis from the center of
a matching accented three-word span attested in at least two seed
verses. For isolated exact forms, five attested verses must agree on
the lemma and part of speech. Three suffice when the exact form is
also present in an already aligned verse. If at most three parses
remain plausible after five attestations, the word panel reports the
alternatives with the same representative gloss. A competing lexical
identity vetoes the transfer. Existing tags and reviewed word-level
corrections retain precedence. The reviewed form list also covers
frequent names and unambiguous inflections encountered in the audit.

| Book | Recognized words | Glossed | Missing morphology | Unrecognized Greek-containing chunks |
| --- | ---: | ---: | ---: | ---: |
| Genesis | 32,200 | 30,055 | 2,145 | 24 |
| Psalms | 34,231 | 32,900 | 1,331 | 9 |
| Jonah | 1,080 | 1,080 | 0 | 0 |
| Nahum | 931 | 931 | 0 | 0 |
| Habakkuk | 1,091 | 1,090 | 1 | 0 |
| Zephaniah | 1,223 | 1,223 | 0 | 0 |
| Jeremiah | 28,777 | 27,570 | 1,207 | 5 |
| Baruch | 2,590 | 2,457 | 133 | 0 |
| Total | 102,123 | 97,306 | 4,817 | 38 |

All tagged words have glosses. The same per-verse TSV command above
lists the remaining occurrences. Swete text and scan discrepancies
should be checked against print before editing display text. The
remaining Greek forms need corroboration from their verse context,
another reliable morphology source, or a word-level review.

### Translation-assisted contextual glosses

[Brenton's 1851 English Septuagint](https://ebible.org/bible/details.php?id=eng-Brenton)
is public domain. The comparison used eBible's verse-per-line text with
SHA-256 `395f6caf674a6503f236493bb10e71731185823cd27881e1c6b59cf939b9c821`.
Review the Greek clause against the corresponding translated passage.
Matching verse labels are only a starting point. For example, Swete
Baruch 3:37 corresponds to Brenton 3:36 for the clause about Israel.
Common names and repeated forms use the reviewed Greek spelling and a
matching English cue in the verse. The release records the checked
occurrence and the Brenton passage.

The reader displays a dotted underline beneath a contextual gloss and
shows its source and passage reference in Word Details. It leaves the lexical
form and parsing unverified. The lookup requires both the raw Swete
fingerprint and exact displayed word at its position. Dictionary
entries retain precedence, and contextual choices do not go into the
morphology files, Strong's links, or combined lexicon.

| Book | Contextual glosses | Recognized words still unglossed |
| --- | ---: | ---: |
| Genesis | 1,006 | 1,139 |
| Psalms | 643 | 688 |
| Jonah | 0 | 0 |
| Nahum | 0 | 0 |
| Habakkuk | 1 | 0 |
| Zephaniah | 0 | 0 |
| Jeremiah | 635 | 572 |
| Baruch | 129 | 0 |
| Total | 2,414 | 2,399 |

Overall, 99,722 of 102,121 recognized words have a displayable gloss
(97.7%). The concordance pass added 1,420 glosses to 994 previously
recorded contextual glosses.

[Open LXX's word-aligned concordance](https://openlxx.org/data/) is CC0.
The December 11, 2026 snapshot of `gsb.sqlite.gz` used here has SHA-256
`f078e2a6531799d27d43ca689908906d5ccdfe345ca081012ef1d8f88a520d5a`.
The review paired source words with the same native Swete label, then
compared the word and its surrounding Greek. Candidates required a
unique best position with supporting neighboring words. Diacritic-only
matches needed more matching neighbors. The available corroboration
included a lemma witnessed elsewhere in the book, an English form shared
with Brenton, or a reviewed Greek lemma and sense. The project describes
the Open LXX translation as a draft, so the review used its concordance
and Greek alignment as evidence for individual words. It excluded
ambiguous anchors and generic source labels. An independently checked
source gloss can retain its dictionary form when the English rendering
covers a whole phrase.

The same First1K Greek spelling ἢν is glossed “which” in Genesis 12:1
and “was” in Genesis 13:2. The contextual entries preserve the displayed
spelling and carry no grammar tag or NT link.

#### Review queue for remaining forms

The 4,085 recognized occurrences before the preceding Brenton pass reduced to 3,304
spelling groups when grouped by case, Unicode form, acute or grave accent,
and final sigma. The audit found 610 occurrences with an exact-in-group
Swete witness, 677 with a candidate differing in diacritics, and 107 with an adjacent pair that matches a known word
when joined. The lists can overlap. The queue retains each occurrence and its
raw verse fingerprint.

1. Review repeated spellings first. Compare the attested Swete lemma, part
   of speech, and dictionary gloss against the target Greek clause.
2. Use the Brenton passage to check the sense, name, or sentence role.
   Verify the clause across adjacent verses if numbering or verse
   boundaries differ. The Brenton cue flags an exact English word shared
   by the candidate verse and a single attested gloss. It can flag a
   different word in the same verse, so check the Greek before applying
   any proposed gloss.
3. When the contextual sense is clear, record one English gloss with the
   Greek position, exact chunk, raw fingerprint, and source reference.
   Keep morphology and lexical identity unverified when the evidence
   only supports the meaning in that passage.
4. Check the printed Swete when the reading appears corrupted or split.
   For example, the TEI form ἱστᾶι in Genesis 15:1 receives “will be”
   based on Swete’s ἔσται and the corresponding Brenton clause. In
   [Swete III, pp. 354–355](https://dir.sermon-online.com/greek/HenryBarclaySwete/Greek-The_Old_Testament_In_Greek_According_To_The_Septuagint_Part_3_1907.pdf#page=189),
   Baruch 2:24 prints οὓς as one word, and Baruch 3:3 splits ἀπολλύμενοι
   at a line break. The display restores the two words, which both
   receive dictionary glosses through the pinned alignment. This reduces
   the recognized-word denominator by two, preserves the raw TEI and
   clears Baruch's last four unglossed fragments. The audit separately
   reports 38 unrecognized Greek chunks.

For the full queue, use Brenton’s verse-per-line (VPL) text as follows.
Supply work IDs after the flags to review specific books.

```sh
node --import tsx scripts/generate/audit-lxx-glosses.ts --review --brenton eng-Brenton_vpl.txt
```

## Pinned work inventory

The work IDs come from the [First1KGreek text-group tree](https://github.com/OpenGreekAndLatin/First1KGreek/tree/eb81494731fd632f582c4b94634127bdbd596b43/data/tlg0527)
and the edition attribution from its CTS metadata. The corresponding Rahlfs
seed names come from the pinned OpenScriptorium tree. A seed name establishes
that a book-level morphology file exists. The alignment column reports the
number of Swete verses with at least one proposed transfer and the share of
Swete words with a proposed analysis. These probes used the current reader
parser and automatic morphology alignment. A high percentage measures
transfer coverage. Release still requires reviewing matches, unmatched text,
variant witnesses and verse geometry. The released pilot rows include their
own reviewed corrections, which were outside the preliminary probe.

| CTS work | Work | Pinned Swete TEI suffix | Rahlfs seed | Verses with analyses / total · annotated words | Import note |
| --- | --- | --- | --- | --- | --- |
| `001` | Genesis | `grc1` | `genesis` | 1,409/1,523 · 79.5% | Released pilot with reviewed corrections. |
| `002` | Exodus | `grc1` | `exodus` | 1,018/1,160 · 81.1% | Review before release. |
| `003` | Leviticus | `grc1` | `leviticus` | 822/858 · 89.7% | Review before release. |
| `004` | Numbers | `grc1` | `numbers` | 1,115/1,285 · 78.8% | Review before release. |
| `005` | Deuteronomy | `grc1` | `deuteronomy` | 859/948 · 82.3% | Review before release. |
| `006` | Joshua | `grc1` | `joshua-vaticanus-b` | 579/661 · 77.2% | CTS metadata names Vaticanus and Alexandrinus. Audit manuscript-specific alignment before release. |
| `008` | Judges (Alexandrinus) | `grc1` | `judges` | 218/618 · 26.9% | Alexandrinus only in this pin. Compare witness-specific morphology and acquire the Vaticanus text separately. |
| `010` | Ruth | `grc1` | `ruth` | 80/85 · 82.3% | Review before release. |
| `011` | 1 Kingdoms | `grc1` | `1-samuel` | 679/769 · 77.1% | Review before release. |
| `012` | 2 Kingdoms | `grc1` | `2-samuel` | 609/695 · 75.2% | Review before release. |
| `013` | 3 Kingdoms | `grc1` | `1-kings` | 694/830 · 73.8% | Review before release. |
| `014` | 4 Kingdoms | `grc1` | `2-kings` | 626/721 · 74.3% | Review before release. |
| `015` | 1 Chronicles | `grc1` | `1-chronicles` | 582/922 · 58.4% | Low automatic coverage. Review divergence and versification before release. |
| `016` | 2 Chronicles | `grc1` | `2-chronicles` | 767/827 · 79.4% | Review before release. |
| `017` | 1 Esdras | `grc1` | `1-esdras` | 329/430 · 68.3% | Separate work from 2 Esdras. No WLC counterpart. |
| `018` | 2 Esdras | `grc1` | `2-esdras` | 462/649 · 72.6% | Single Swete work. Map openings separately to Ezra and Nehemiah if offering Hebrew switching. |
| `019` | Esther | `grc1` | `esther-greek` | 235/266 · 85.7% | Keep the prologue and Greek additions in their native order. Chapter numbers differ from reader indices. |
| `020` | Judith | `grc1` | `judith` | 334/339 · 88.7% | Review before release. |
| `021` | Tobit | `grc1` | `tobit` | 198/243 · 74.2% | Check the Vaticanus/Alexandrinus rendition against the separate Sinaiticus text and analyses. |
| `023` | 1 Maccabees | `grc1` | `1-maccabees` | 857/921 · 81.2% | Review before release. |
| `024` | 2 Maccabees | `grc1` | `2-maccabees` | 531/553 · 86.6% | Review before release. |
| `025` | 3 Maccabees | `grc1` | `3-maccabees` | 222/227 · 91.0% | Review before release. |
| `026` | 4 Maccabees | `grc1` | `4-maccabees` | 397/481 · 71.2% | Review before release. |
| `027` | Psalms | `grc1` | `psalms-lxx` | Released · 86.4% | Released pilot. Direct reader verses exclude five nested TEI verse elements in the Psalm 3 headings. Preserve Psalm 151. |
| `028` | Odes | `grc1` | `odes` | Blocked | Odes IVa and IVb and the division at Ode XIV require structural handling. |
| `029` | Proverbs | `grc1` | `proverbs` | 883/928 · 90.5% | Review before release. |
| `030` | Ecclesiastes | Metadata only | `ecclesiastes` | Blocked | CTS metadata only. A pinned Swete transcription must be acquired. |
| `031` | Song of Songs | `grc1` | `song-of-solomon` | 100/116 · 79.7% | Review before release. |
| `032` | Job | `grc1` | `job-lxx` | 976/1,077 · 83.4% | Review before release. |
| `033` | Wisdom of Solomon | `grc1` | `wisdom` | 389/424 · 86.9% | Pinned TEI chapter labels jump from 14 to 16 and end at 20. Verify against the print edition before mapping. |
| `034` | Sirach | `grc2` | `sirach` | 1,227/1,369 · 83.0% | Swete is grc2. The grc1 file is Hart’s Codex 248 transcription. |
| `035` | Psalms of Solomon | `grc1` | `psalms-of-solomon` | 178/332 · 52.7% | Low automatic coverage. Review verse segmentation and source differences. |
| `036` | Hosea | `grc1` | `hosea` | 193/197 · 88.5% | Native chapter identity before adding any Hebrew counterpart map. |
| `037` | Amos | `grc1` | `amos` | 138/146 · 84.9% | Review before release. |
| `038` | Micah | `grc1` | `micah` | 99/105 · 83.6% | Review before release. |
| `039` | Joel | `grc1` | `joel` | 68/73 · 86.1% | Preserve the three Swete chapter labels. Review the Hebrew chapter boundaries separately. |
| `040` | Obadiah | `grc1` | `obadiah` | 19/21 · 82.8% | Review before release. |
| `041` | Jonah | `grc1` | `jonah` | 48/48 · 100% | Complete in this PR. WLC chapter openings match. |
| `042` | Nahum | `grc1` | `nahum` | 48/48 · 100% | Released with reviewed morphology, glosses, and anchored WLC switching. |
| `043` | Habakkuk | `grc1` | `habakkuk` | 56/56 · 99.9% | Released with reviewed morphology, glosses, and WLC chapter switching. |
| `044` | Zephaniah | `grc1` | `zephaniah` | 51/51 · 100% | Released with complete morphology and glosses and anchored WLC switching. |
| `045` | Haggai | `grc1` | `haggai` | 35/37 · 87.0% | Include in the corpus run. Check the two unaligned verses and chapter boundaries against WLC. |
| `046` | Zechariah | `grc1` | `zechariah` | 200/210 · 85.6% | Review before release. |
| `047` | Malachi | `grc1` | `malachi` | 52/55 · 83.2% | Review before release. |
| `048` | Isaiah | `grc1` | `isaiah` | Blocked | At 32:1 the TEI has a preceding verse division labeled head. Handle it as a heading. The grc2 file is Ottley’s edition. |
| `049` | Jeremiah | `grc1` | `jeremiah-lxx` | 1,242/1,293 · 88.0% | Released pilot. Retain its displaced oracles and chapter-opening Hebrew mapping. |
| `050` | Baruch | `grc1` | `baruch` | 134/141 · 88.1% | Released in this proposal. Native chapter and verse labels, separate LXX-only reader ID. |
| `051` | Lamentations | `grc1` | `lamentations` | 136/150 · 82.4% | Review before release. |
| `052` | Letter of Jeremiah | `grc1` | `letter-of-jeremiah` | Blocked | Swete puts 72 verse divisions directly under the work. Support a chapterless native reference. |
| `053` | Ezekiel | `grc1` | `ezekiel` | 1,188/1,262 · 86.7% | Review before release. |
| `054` | Susanna (Old Greek) | `grc1` | `susanna` | 36/46 · 75.1% | Separate Old Greek work. |
| `055` | Susanna (Theodotion) | `grc1` | `susanna-theodotion` | 62/64 · 87.9% | Separate Theodotion work. |
| `056` | Daniel (Old Greek) | `grc1` | `daniel` | 393/416 · 87.6% | Separate Old Greek work. |
| `057` | Daniel (Theodotion) | `grc1` | `daniel-theodotion` | 394/412 · 87.8% | Separate Theodotion work. |
| `058` | Bel and the Dragon (Old Greek) | `grc1` | `bel-and-the-dragon` | 29/35 · 73.8% | Separate Old Greek work. |
| `059` | Bel and the Dragon (Theodotion) | `grc1` | `bel-and-the-dragon-theodotion` | 27/36 · 64.3% | Separate Theodotion work. |
| — | Judges (Vaticanus) | Outside pinned text set | `judges-vaticanus-b` | Blocked | Acquire a pinned transcription of the separate witness. |
| — | Tobit (Sinaiticus) | Outside pinned text set | `tobit-sinaiticus` | Blocked | Acquire a pinned transcription of the separate witness. |
| — | Enoch (Greek fragments) | Outside pinned text set | No matched seed | Blocked | Volume III includes Greek fragments. Pin a licensed edition-faithful transcription and preserve the fragment references. |

Swete’s [Volume III preface](https://www.ccel.org/ccel/swete/lxx3/htm/iii.htm)
identifies the Enoch and Odes material and describes the Greek fragments.
The First1KGreek text-group pin lacks working text files for some items in
the print edition. Track those as source gaps until a verified transcription
and redistribution terms are available.

## Restored text in square brackets

[Printed Swete I, pp. 2–3](https://dir.sermon-online.com/greek/HenryBarclaySwete/Greek-The_Old_Testament_In_Greek_According_To_The_Septuagint_Part_1_1907.pdf#page=15)
uses square brackets in Genesis 1:20–25 and 1:29–2:3 for letters
and words missing from Codex Alexandrinus (A). The brackets can cross
word, verse, and chapter boundaries. For instance, the printed span
starting at `[γῆς` in 1:22 closes within `ἐγέ]νετο` in 1:23. The
pinned TEI omits the opening bracket at `γῆς` and the breathing on
the second `ἐγ[ένετο`. The reader corrects these two display forms
and restores the printed accent on `τοῦ` in 1:20 and the opening
bracket before `ὁ οὐρανός` in 2:1. Raw TEI fingerprints and whitespace
indices are retained. The second `ἡμέρα` in 1:31 is a duplicated
word in the pinned transcription. Its removal is outside this
bracket fix.

The reader displays `θ[εὸς`, `πληθ[ύνεσθε` and `θα]λάσσαις` as
single tap targets. Alignment and gloss lookup use θεὸς, πληθύνεσθε
and θαλάσσαις. Square brackets stay at their source positions in the
Greek display, including the unpaired mark at Psalm 96:12. The new
morphology URL and normalized cache key refresh prior installations.
While offline without the current assets, the reader can fall back to
a previously cached normalized chapter and retry on a later launch.

The paired coverage counts below use the same words for each selected
subset. “Bracket-bearing” counts the chunks touched by a bracket in
the reviewed display. Whole words inside a restoration are also
included in the book-wide and Genesis 1:22–23 counts.

| Scope | Bracket-bearing verses / word chunks | Morphology before → after | Glosses before → after | Verified NT links before → after |
| --- | ---: | ---: | ---: | ---: |
| Genesis, whole book | 12 / 71 | 25,579 → 25,675 | 25,395 → 25,493 | 21,271 → 21,352 |
| Genesis, bracket-bearing words | 12 / 71 | 23 → 71 | 21 → 71 | 18 → 61 |
| Genesis 1:22–23, all 31 words | 2 / 12 | 16 → 31 | 16 → 31 | 14 → 27 |
| Psalms, whole book | 1 / 1 | 29,561 | 29,325 | 25,056 |
| Psalms, bracket-bearing words | 1 / 1 | 1 | 1 | 1 |
| Jeremiah, whole book | 0 / 0 | 25,325 | 25,152 | 21,058 |
| Baruch, whole book | 0 / 0 | 2,282 | 2,252 | 1,938 |
| Jonah, whole book | 0 / 0 | 1,080 | 1,080 | 898 |
| Nahum, whole book | 0 / 0 | 931 | 931 | 749 |

Genesis has 38 additional recognized Greek word chunks. Aligning more
of the affected verses accounts for gains beyond those 38 words. Its
ambiguous NT-link occurrences rose from 3,180 to 3,192 and unmatched
occurrences from 1,086 to 1,089. Ten bracket-bearing words lack a
verified NT match. The shared lexicon retains all 1,738 prior shared
entries and adds ζῷον. The [coverage report](lxx-crosswalk-coverage.json)
lists the bracket-bearing verses and their counts.

## Genesis spelling and elision follow-up

Printed Swete I, p. 1, reads συστήματα at Genesis 1:10. The TEI has
συστέματα. The display correction keeps the original fingerprint, and
the morphology transfers from the seed’s σύστημα. The representative
editorial gloss is “collection,” in context a collection of waters.

At 1:11–12, the Swete text reads καθ’ before rough-breathed ὁμοιότης.
It is κατά with its final vowel elided and τ aspirated to θ. The seed
writes καθ᾿ and already assigns the lemma κατά. The aligner treats the
two terminal apostrophe glyphs as equivalent while preserving the word
as printed. This also recovers analyses lost to the same glyph mismatch
elsewhere in Genesis, Psalms, Jeremiah, and Baruch.

## Import and validation

1. Find the full CTS edition URN and check the TEI publication metadata.
   Record a pinned commit and attribution in the source registry. Verify
   that the Rahlfs source uses the intended work and witness.
2. Compare the TEI’s native chapter and verse labels with the printed
   edition. Check nested sections, prologues, headings, suffixes and repeated
   labels. Preserve the labels in citations and cache references. Use a
   distinct edition-native work ID for Greek-only works or parallel versions.
   Reserve a distinct reader number for LXX-only works and map to Hebrew only
   after verifying chapter openings. Keep single-chapter and chapterless
   citations distinct. Inspect square brackets in the running text against
   print, including spans crossing verse or chapter boundaries and isolated
   marks. The shared tokenizer preserves these marks in Greek display and
   omits them from lexical lookup. Check unfamiliar editorial conventions
   before relying on the rule.
3. Register the work and matching morphology seed in `LXX_WORKS`. Extend
   the pinned filename handling when the Swete edition uses a suffix other
   than `grc1`. Register special label handling only after comparing the
   actual TEI. Add exact, fingerprint-compatible corrections for reviewed
   cases. Leave ambiguous alignments or source gaps as unannotated Greek.
4. Run `npm run generate:lxx -- WORK`,
   `npm run generate:lxx-glosses -- WORK`, and
   `npm run generate:lxx-crosswalk`. Review coverage by work, the changed
   lexeme identities, real examples, and the combined lexicon source IDs.
   Aim for one credited representative gloss on every recognized word.
   Review unglossed words by lemma and part of speech against reliable
   sources, including words that first need morphology review. Record
   any remaining gaps in occurrences and lemma/POS types.
   Use `bracketedVerses` in the machine-readable coverage report to find
   every displayed verse with square brackets and the morphology, gloss,
   and NT-link counts for word chunks carrying those marks. Check adjacent
   words where normalization affects verse alignment.
   Rerun generation against the same pins and check for byte-identical
   output. Record attribution for Swete (CC BY-SA 4.0), OpenScriptorium,
   MACULA/SBLGNT and TBESG (CC BY 4.0), and the Berean gloss column
   (public domain). Keep TBESG source rows at the source.
5. Run typecheck, lint, tests, production build and the Ubuntu 24.04
   Chromium workflow. Exercise Original/Both/Gloss, parsing, source labels,
   a verified NT link, Hebrew fallback and a cached offline reopen.

Use this checklist for each work within the [full-corpus run](#first-implementation-checkpoint).
Haggai, Ruth and Judith are validation examples. Process the rest of
the inventory in the same run.
