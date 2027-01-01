# restart.md — project state and reference

Last updated 2027-01-01. **Two pieces of work are open, in this order: the dictionary, then the removal of Wong's text.** See “Open work”. Start anything else only when the user asks for it.
The full work log, with the finished plans and prompts, is in git: `git show 16162c0:docs/restart.md`.

## What this project is

A reading-focused PWA for the Greek New Testament, the Hebrew Old Testament and the Septuagint (Vite + React + TypeScript, GitHub Pages). It is not a diagramming app.
`hutima/ScriptureDiagrammer` is a separate app that reads this site's `public/lxx-trees/`, `lxx-verse-map.json` and `english-lxx/`: keep their paths and formats stable.
Decisions: `docs/adr/0001-day-one-decisions.md` and its amendments. Sources: `docs/data-sources-and-licenses.md`. Changes: `CHANGELOG.md`.

## Finished state

- **Greek Old Testament:** all 57 works of Swete, 601,851 words, with text, morphology, glosses and provisional, machine-made syntax tags. Lines, titles and stanza gaps are set for poetry.
- **English:** the BSB, with a word-by-word Gloss mode. Books the BSB lacks use the World English Bible, linked to the Greek, or a proofread machine translation with a warning (six books).
- **Dictionary:** LXX and NT in one list; spellings of one word are one row, and two Strong's numbers are always two rows (user rule).
- **Shared data:** `public/lxx-trees/` (diagrams) and `public/lxx-verse-map.json` (Greek verse to English verse).

## Open work (asked for by the user, 2027-01-01)

How the user wants it done:

- Finish 1 before starting 2. Commit each piece, and merge it to live as it passes its checks; then check the live site.
- At 95% of the 5-hour limit start nothing new, write the state here, and schedule a restart for when the limit resets.
- Orchestrate: hand work to at most two subagents at a time, cheaper models where accuracy allows. Cost matters more than speed, accuracy more than both.
- Bring a decision to the user with the current and the proposed text side by side.

### 1. Abbott-Smith's lexicon in the word details

The senses of Abbott-Smith (1922, public domain), lightly modernized, go below today's definition. The user wants all words in, and every entry checked against the original first.

- **Files** (git-ignored, on the user's computer): `.generate-cache/abbott-smith/`. `abbott-work/entries.json` is the condensed lexicon (5,407 entries). `abbott-work/review/001.md` to `014.md` set each entry's SOURCE beside PROPOSED; `simple.md` has 1,803 one-gloss entries that a script compared. `abbott/src` is the original XML. `samples.md` shows the form.
- **Checking:** readers go through the sheets in order and write corrected entries to `abbott-work/fixes/NAME.json` ({key: entry}), with `.tsv` (error, current, corrected), `-pattern.md` (repeated script errors) and `-progress.md` (where they stopped). About three sheets to a reader. The first has 001 to 003. Then audit a sample of each reader's work.
- **Display:** branch `abbott-smith`: `scripts/generate/abbott-smith.py` joins entries and fixes into `public/wordstudy/abbott-smith.json`; a “Senses” row in `DetailPanel.tsx`; credits, tests.
- **Decided, and approved by the user:** no senses, only today's definition, for Ἰουνία, ἀρσενοκοίτης, μαλακός and Φοίβη; left out: σάρξ 3b and γυνή 3 (“a deaconess”). διάκονος, δικαιόω, αἷμα and the ἱλασ- words stay as the lexicon has them.
- **Done when** all sheets are read, patterns are fixed in the script, corrections are in, and the release is live.

### 2. Remove what depends on Wong

Replace what comes from Wong's LXX-Swete-1930, which is GPL v3, by going back to the original scans of Swete on archive.org. They are public domain; volumes [II](https://archive.org/details/oldtestamenting02swet) and [III](https://archive.org/details/oldtestamenting03swet) are already cited in `docs/data-sources-and-licenses.md`.

- **Text taken from Wong:** 1 Kingdoms 4:22 and 8:22, 2 Kingdoms 23:30, 3 Kingdoms 1:49 and 18:9 (lost clauses), the additions in Wisdom 3:5–3:17, and the closing clause of Jeremiah 45:6. Type each from the scan. The printed Swete skips 2 Kingdoms 23:30, so that verse needs another public domain edition, or a note that Swete leaves it out.
- **Corrections that rest on Wong alone:** find them first by comparing text files and git history, without opening a scan. Where First1KGreek or Jasinski has the same reading, no scan is needed.
- **Keep scan reading to a minimum (user rule): it is expensive.** Open only the pages of the passages above and of the corrections left on that list, several per page where they fall together. Read no whole books or chapters, and nothing twice: note page and result for each.
- **Then:** retag only sentences whose words changed, republish `public/lxx-trees/`, drop Wong from `SourcesModal.tsx` and `docs/data-sources-and-licenses.md`, and make the scans the first witness in “Changing LXX text or data”.

## Architecture map (src/)

- `domain/schema.ts` — ReadingToken/Verse/Chapter (Zod), flat, no syntax.
- `domain/normalize.ts` — foldAccents/foldGreekSearch/tidyGloss.
- `io/books.ts` — GNT_BOOKS (27, file names + chapter counts), OT_BOOKS
  (39, macula codes incl. `HOS`), `otChapterFile()`.
- `io/lowfat.ts` — Greek+Hebrew Lowfat XML → chapters (reads `<w>` leaves
  only, sorted by fixed-width xml:id, grouped by `ref="JHN 1:1!4"`).
- `io/sources.ts` — source registry, fixture→local→upstream fetch chain,
  in-memory + IndexedDB chapter cache, `prefetchAdjacent`.
- `io/strongs.ts` — compact lexicon loader, `normalizeStrong`, ranked
  `searchStrongs` (cap 40).
- `search/morphology.ts` — structured SearchQuery, `matchToken`,
  chapter-streaming `searchScope` (progress/cancel, cap 300).
- `persistence/db.ts` — idb `gnt-reader` v1, store `chapters`, zod-guarded.
- `state/store.ts` — zustand: position, displayMode, selection, panels;
  localStorage `gr:lastRef`/`gr:displayMode`; `visibleChapter` tracks the
  scrolled-to chapter separately from navigation `chapter` (debounced
  `gr:lastRef` write + `pagehide` flush — FL-008).
- `ui/` — App shell, Reader (sentinels/compensation — see FL-004; width-gated
  reflow anchor + visible-chapter scroll tracking — FL-008, `ui/anchor.ts`),
  VerseView/TokenSpan (`after` separator rules), DetailPanel (side panel /
  bottom sheet), BookPicker (current-chapter highlight follows
  `visibleChapter`), SearchPanel, StrongsPanel, morph chips.
- `sw.ts` + `pwa/pwa.ts` — precache shell, runtime corpus cache (`CORPUS_CACHE`) cache-first
  for XML+lexicon, wait-then-user-prompted update flow (FL-001).

## Verified commands

- `npm ci` · `npm test` · `npm run typecheck` · `npm run lint` ·
  `npm run build` · `npm run preview` · `npm run icons`
- Fresh-clone gate: `d=$(mktemp -d) && git clone . "$d/fresh" && cd
  "$d/fresh" && npm ci && npm test && npm run build`

## Key data facts

- GNT: `https://raw.githubusercontent.com/Clear-Bible/macula-greek/main/SBLGNT/lowfat/NN-book.xml`
  (per BOOK, John ≈ 12 MB). OT: `…/macula-hebrew/main/WLC/lowfat/NN-Code-CCC-lowfat.xml`
  (per CHAPTER). Fixtures bundled: John 1, Genesis 1 (verbatim slices).
- `<w>` attrs — Greek: lemma/strong/gloss/english/case…mood/morph/after,
  ref="JHN 1:1!4", xml:id="n43001001002". Hebrew: morpheme-segmented
  (shared wordIndex), transliteration, strongnumberx (suffix "0871a"),
  state/stem/type, lang H|A, after (maqqef ־ joins).
- Strong's JSON: `{ "746": {l,t,g,k} }` in `public/lexicon/`.

## Changing LXX text or data

- `public/lxx/*.xml` holds the final text; nothing corrects it at runtime. Read or edit a verse with `scripts/generate/lxx_text.py`. Larger changes: `scripts/generate/swete_wave/README.md`.
- Correct clear scan errors only. Compare Wong first, then Jasinski; another edition only breaks a tie. Never replace a sound Swete reading, and do not copy NETS. The printed pages can be read on archive.org
  (`oldtestamenting01swet`, `02swet`, `03swet`) without a download.
- After a text edit, reviewed parsings and glosses must follow the verse: `lxx-openlxx-fallback.json` and `lxxContextGlosses.json` are keyed by the verse's fingerprint, `lxx-low-parses.json` by word position. Compare `public/lxx-morph` before and after.
- Syntax tags live in `.generate-cache/lxx-syntax/chunks/` (only on the user's Mac); `npm run generate:lxx-syntax:compile` writes `public/lxx-syntax/`. After a change to tags, parsings or glosses, rebuild the trees
  (`.generate-cache/lxx-syntax/qc-tools/v122/trees/lowfat.py`, then `publish-lxx-trees.ts`) and run `lxx_verse_map.py`; the verse map learns from the lemmas, so check that it did not move by accident.
- `generate:lxx-glosses -- WORK` rebuilds the shared gloss file from that work alone: run it for all works.
- Before a commit of data or code, `bash scripts/generate/swete_wave/verify.sh` must end ALL GREEN. Keep old tags only when just accents or capitals changed (user decision).

## Settled: do not change or read again without new evidence

- **Readings confirmed on the printed page:** Judges 3:31 ἄνδρας and 9:33 ἂν εὕρῃ, 3 Kingdoms 5:9 θέλημά μου and 12:24l Ἵνα, ἄρτους, Ezekiel 16:30 πόρνης, Sirach 49:13 νέμουσιν (the English follows the variant Νεεμίου).
- **Judges 9:35:** the archive.org scan has Γάλα, our file and Wong Γάλααδ, perhaps another printing. Left.
- **No Greek in Swete, not a loss:** Exodus 4:26, Deuteronomy 23:2, 23:12 and 25:16, Psalms 43:8 and 54:6.
- **Words the verse does not settle:** Joshua 15:4 Σελμῶναν, 1 Kingdoms 1:1 Ἠλείου, 2 Kingdoms 3:15 Σέλλης, 3 Kingdoms 4:14 Μααναιεῖον, 4 Kingdoms 22:3 Ἐλίου, 1 Esdras 5:20 Χαδιάσαι and 5:53 χάρα, 4 Maccabees 15:4 τα, Job 41:20 σφυρά, Wisdom 17:21 ἐπέτατο.
- **Syntax:** what `tag_lint.py` still flags is lists, headings, damaged text or defensible. 27 doubtful sentences are marked `unsure` in `docs/review/lxx-syntax-flags-answers.tsv`; 24 articles before a participle can be read two ways. 497 suspect participles were judged one by one: see `docs/review/lxx-participle-tags.tsv`.
- **Verse map:** doubtful are Greek Exodus 38:9 and 40:6 and 3 Kingdoms 10:23; 3 Kingdoms 2:46a-i has no English by design. Proverbs 17:12 keeps its English.
- **Machine translation:** 17 verses are `unsure` in `docs/review/lxx-machine-english-answers.tsv`, because the Greek is unclear. The 13 words marked `SCAN?` there have the same spelling in Wong.
- **Poetry:** Haggai and Ecclesiastes stay prose.

## Checking a release

1. In an existing installation, open Settings online, check for an update and accept it. Reopen a previously saved LXX chapter. Confirm the XML, morphology and syntax URLs use the book’s digest version and that syntax appears. Compare with a fresh installation.
2. Confirm a previously cached chapter still opens offline. A fallback is not evidence of the new release. Reconnect and restart to retry an incomplete download. Use Clear cache & reload only online as a last resort. It also removes normalized chapters.
3. Keep the FL-009 tests. Rebuild after changing files. Bump the tokenization revision for parser or alignment changes that leave data files unchanged. Preserve the waiting-worker policy.

## Known traps

- FL-001 stale SW: bump `CORPUS_CACHE` in src/sw.ts in the SAME commit as any
  cached-data shape/URL change; never skipWaiting on install.
- FL-002 Pages subpath: relative paths only; invariant tests enforce.
- FL-003 happy-dom XML: lower-case tag compares; xml:id via two paths.
- FL-004 scroll anchoring: `.reader{overflow-anchor:none}` + manual
  compensation; observers must be recreated per rendered range.
- Hebrew morphemes share verse wordIndex — never dedupe by ref; `after`
  absent = joined, `־` = joined with maqqef.
- GNT loads whole books (12 MB) — first open of a big book online is slow;
  IndexedDB makes reopen instant. Don't "optimize" by fetching per chapter
  upstream (no such files exist).
- Unicode: Hebrew comparisons in tests must NFC-normalize both sides.

## Record of the LXX correction waves

Finished. Written by `scripts/generate/swete_wave/ledger.py`; do not edit it by hand.

<!-- swete-ledger:start -->
Updated 2026-12-31T00:50Z. Maximum 3 simultaneous workers; nested subagents disabled. Never restart `resume_luna.py` unchanged.

#### Swete Correction & Syntax Progress
| Stage | Works | Status | Notes |
| --- | --- | --- | --- |
| Missing passages, planner, tests | `012`, `027`, all plans | **Done** (`ee2a00e`, `0523c82`) | Planner output is local in `.generate-cache/lxx-syntax/swete-plans/` |
| Fixes wave1 | `013`, `014` | **Done** (`3667579`) | 638 + 804 repairs, Bucket B backlog cleared |
| Already clean | `039`, `040`, `045` | **Done** | 0 fixes needed |
| Fixes wave2 | `013`, `014` | **Done** (2026-12-30) | 12 + 6 unspaced-elision repairs; 20 sentences retagged, 2,297 reused |
| Fixes wave3 | `010`, `036`, `037`, `038`, `041` | **Done** (2026-12-30) | 219 automatic + 15 resolved repairs, incl. restored clauses in Ruth 2:2 and 4:22; 176 sentences retagged |
| Fixes wave4 | `011`, `012`, `027` | **Done** (2026-12-30) | 1,517 reviewed or automatic repairs incl. restored 1 Kingdoms 4:22 and clauses lost by the scan; 1,205 sentences retagged |
| Fixes wave5 | `001`, `002`, `003`, `004`, `005`, `006`, `008` | **Done** (2026-12-30) | 4,688 reviewed repairs in the Pentateuch, Joshua and Judges; changed sentences retagged, accent-only sentences kept their old tags |
| Fixes wave6 | `015`, `016`, `017`, `018`, `019`, `020`, `021`, `022`, `023`, `024`, `025`, `026` | **Done** (2026-12-30) | Chronicles to 4 Maccabees corrected against Wong; changed sentences retagged, accent-only sentences kept their old tags |
| Fixes wave7 | `028`, `029`, `030`, `031`, `032`, `033`, `034`, `035` | **Done** (2026-12-30) | Odes to Psalms of Solomon corrected against Wong; Wisdom 3:5-3:17 restored; misread full stops repaired before tagging |
| Base text wave8 | `042`, `043`, `044`, `046`, `047`, `048`, `049`, `050`, `051`, `052`, `053`, `054`, `055`, `056`, `057`, `058`, `059` | **Done** (2026-12-30) | Corrected all 17 remaining base texts, regenerated morphology and glosses, and checked verse boundaries. Syntax pending. |
| Syntax wave9 | `042`, `043`, `044`, `047`, `052`, `058`, `059` | **Done** (2026-12-30) | Compiled seven books with no fallbacks. Checked verbal tag alignment against morphology and reviewed lint flags. |
| Syntax wave10 | `054`, `055` | **Done** (2026-12-30) | Compiled both versions of Susanna with zero fallbacks. Checked article and verb alignment. |
| Syntax wave11 | `050`, `051` | **Done** (2026-12-30) | Baruch and Lamentations compiled without fallbacks. Lamentations S7 and S206 have verbal readings despite noun morphology. Revisit morphology with later catch-up. |
| Syntax wave12 | `046`, `057` | **Done** (2026-12-30) | Compiled Zechariah and Daniel (Theodotion), 808 sentences across nine batches. No fallbacks. Reviewed remaining lint warnings including 046 S207 and 057 S3 morphology ambiguities. |
| Syntax wave13 | `056` | **Done** (2026-12-30) | Compiled Daniel (Old Greek), 595 sentences in six batches, no fallbacks. Added drift checks to tag_lint.py after small-model workers degraded on later batches; about 60 sentences corrected by hand. |
| Syntax wave14 | `048` | **Done** (2026-12-30) | Compiled Isaiah, 1749 sentences in 13 batches, no fallbacks. Also corrected vocatives, existential clauses and clause numbering in Daniel (Old Greek). |
| Syntax wave15 | `049` | **Done** (2026-12-30) | Jeremiah, 1,515 sentences, 15 batches, zero fallbacks. Reviewed the sole drift warning in b0014 (1/14, 7.1% raw). S1508 δακτύλων τεσσάρων is a predicate of measure, retained as p. |
| Syntax wave16 | `053` | **Done** (2026-12-30) | Ezekiel, 15 batches. Initial automated syntax pass complete for all 57 works. Punctuation and QC remain. |
| Fixes wave17 | `001`, `002`, `003`, `004`, `005`, `006`, `008`, `010`, `011`, `012`, `013`, `014`, `015`, `016`, `017`, `018`, `019`, `020`, `021`, `023`, `024`, `025`, `026`, `036`, `037`, `038`, `039`, `041`, `045`, `048` | **Done** (2026-12-30) | QC pass outside Psalms: full stops that were misread commas, queued text patches and stray marks corrected against Wong, 3 Kingdoms 1:49 and 18:9 and 1 Kingdoms 8:22 restored, 303 detached breathings joined to their names. 1,046 sentences retagged, 440 kept. |
| Fixes qc-audit | `001`, `002`, `003`, `004`, `005`, `010`, `011`, `012`, `013`, `015`, `016`, `017`, `018`, `019`, `020`, `021`, `022`, `023`, `024`, `025`, `026`, `027`, `028`, `029`, `030`, `031`, `032`, `033`, `034`, `035`, `036`, `037`, `038`, `039`, `043`, `044`, `045`, `046`, `051`, `052`, `054` | **Done** (2026-12-31) | Older tags corrected without text changes: about 345 sentences with two verbs in one clause or a wrong role fixed by hand, and 166 sentences whose tags were guessed or had slipped along the words retagged from scratch. |
| Fixes wave18 | `006`, `008`, `011`, `019`, `027`, `032`, `054`, `055` | **Done** (2026-12-31) | Psalms: 244 misread full stops, 42 reviewed repairs and other small fixes; words split from their breathing marks rejoined in six other books, and πράγματα in Esther 3:7a. Only the changed sentences were retagged. |
| Fixes qc-morphology | none | **Done** (2026-12-31) | 708 words gained morphology from 196 reviewed forms; 53 sentences corrected from tag_lint in the wave 2-4 books. |
| 1. Remaining compiled-book fixes | none | **Done** | Resolved on disk, awaiting apply: none |
| 2. Remaining base text, morphology, glosses | none | **Done** | Must ship before step 3 |
| 3. Remaining syntax tagging | none | **Done** | `batch_words=2200` |

- **Totals:** 57/57 books compiled, **601,565** words.
- **Tokens:** historical recorded Luna tokens **30,406,955**; Antigravity workflow tokens **2,819,982**; worker tokens since 2026-12-30 **77,693,066** (as reported by each runtime, per worker in `swete.worker_tokens`; orchestrator usage is not included).
<!-- swete-ledger:end -->
