# restart.md — cold-session continuation

Last updated 2026-12-30. LXX syntax release and its QC are complete on main (v1.1, 2026-12-30, cf10854): all 57 works, 601,565 words. Tags are automated and provisional.

## What this project is

A reading-focused GNT/OT PWA (Vite + React + TS, GitHub Pages). NOT a
diagramming app. Reference-only repos (cloned to /workspace in the original
session, NOT dependencies): `hutima/ScriptureDiagrammer`, `hutima/R-learning`
(skills copied to `.claude/skills/`).

Read `docs/adr/0001-day-one-decisions.md` first — architecture, reuse/strip
plan, SW policy. Then this file. Branch: `claude/gnt-ot-reading-pwa-yu5dnq`.

## Current state (all verified-by-execution 2026-07-06)

- MVP complete: reader (continuous scroll, token detail, gloss modes),
  book/chapter picker, morphology search, Strong's search, PWA offline.
- `npm ci && npm test && npm run typecheck && npm run lint && npm run build`
  all green (34 unit/integration tests). Fresh-clone gate passed.
- Real-Chromium smoke passed (9 checks): fixture load, detail panel, gloss
  mode, append/prepend scroll (0.3px drift), search click-through, Strong's
  occurrences, Hebrew RTL, offline reload. Script preserved at
  `docs/verification/browser-smoke.mjs` (run: build, copy a full book XML
  into `dist/gnt/` for hermetic scroll testing, then
  `node docs/verification/browser-smoke.mjs`; needs `npm i --no-save
  playwright-core` and a Chromium at /opt/pw-browsers/chromium or set
  CHROMIUM_PATH).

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
- `sw.ts` + `pwa/pwa.ts` — precache shell, runtime `corpus-v1` cache-first
  for XML+lexicon, wait-then-user-prompted update flow (FL-001).

## Verified commands

- `npm ci` · `npm test` · `npm run typecheck` · `npm run lint` ·
  `npm run build` · `npm run preview` · `npm run icons`
- Fresh-clone gate: `d=$(mktemp -d) && git clone . "$d/fresh" && cd
  "$d/fresh" && npm ci && npm test && npm run build`

## Key data facts (see git history of this file for the full recon notes)

- GNT: `https://raw.githubusercontent.com/Clear-Bible/macula-greek/main/SBLGNT/lowfat/NN-book.xml`
  (per BOOK, John ≈ 12 MB). OT: `…/macula-hebrew/main/WLC/lowfat/NN-Code-CCC-lowfat.xml`
  (per CHAPTER). Fixtures bundled: John 1, Genesis 1 (verbatim slices).
- `<w>` attrs — Greek: lemma/strong/gloss/english/case…mood/morph/after,
  ref="JHN 1:1!4", xml:id="n43001001002". Hebrew: morpheme-segmented
  (shared wordIndex), transliteration, strongnumberx (suffix "0871a"),
  state/stem/type, lang H|A, after (maqqef ־ joins).
- Strong's JSON: `{ "746": {l,t,g,k} }` in `public/lexicon/`.

## LXX Syntax Tagging — Cold-Session Restart Guide (2026-12-28)

### What is shipped and live on `main`
- **Plumbing & UI (complete):**
  - `src/io/lxxSyntax.ts` — compact verse-fingerprinted schema (`LxxSyntaxSchema`, 9 MACULA roles: `s`, `v`, `o`, `o2`, `io`, `p`, `vc`, `adv`, `aux`, `clauseId`, derived `clauseRule`).
  - `src/io/lxx.ts`, `src/io/sources.ts`, `src/domain/schema.ts` — parallel lazy loading of `public/lxx-syntax/<work>.json` (`LXX_TOKENIZATION_REVISION = 'lxx-syntax-2'`, `'lxx-syntax-1'` and `'lxx-corpus-2'` retained for offline upgrades) + `lxxExtraSyntax` so even un-lemmatized Swete words participate in clause highlighting.
  - `src/sw.ts` (`CORPUS_CACHE in src/sw.ts`), `vite.config.ts` (`lxx-syntax/**` in `globIgnores`) — runtime-cached on demand, never precached.
  - `src/ui/VerseView.tsx` & `src/ui/DetailPanel.tsx` & `src/ui/syntax.ts` — colored tap-to-highlight clause tinting (`.syn-*`, identical to GNT / Hebrew OT) and `Automated · provisional` provenance label in `DetailPanel`.
- **Completed & compiled books (`public/lxx-syntax/*.json` — historical subset, see progress JSON for all 57 compiled works):**
  - `001` Genesis (32,211 words, 17 batches, 265,033 bytes, 88.5% roled, 965 OCR flags, 965 reviewed)
  - `002` Exodus (24,390 words, 12 batches, 199,677 bytes, 89.7% roled, 663 OCR flags, 663 reviewed)
  - `003` Leviticus (18,906 words, 10 batches, 151,356 bytes, 90.2% roled, 308 OCR flags, 308 reviewed)
  - `004` Numbers (24,721 words, 13 batches, 202,694 bytes, 91.3% roled, 186 OCR flags)
  - `005` Deuteronomy (22,303 words, 11 batches, 180,452 bytes, 91.0% roled, 0 OCR flags)
  - `006` Joshua (14,601 words, 7 batches, 116,364 bytes, 91.1% roled, 0 OCR flags)
  - `008` Judges (Alexandrinus) (15,547 words, 9 batches, 121,559 bytes, 87.2% roled, 0 OCR flags)
  - `010` Ruth (2,028 words, 4 batches, 15,162 bytes, 86.3% roled, 63 current OCR flags)
  - `011` 1 Kingdoms (19,697 words, 10 batches, 156,638 bytes, 86.6% roled, 0 OCR flags)
  - `012` 2 Kingdoms (17,659 words, 10 batches, 138,779 bytes, 88.0% roled, 0 OCR flags)
  - `013` 3 Kingdoms (20,230 words, 11 batches, 159,881 bytes, 88.9% roled, 1,025 OCR flags, 1,025 reviewed)
  - `014` 4 Kingdoms (18,294 words, 9 batches, 144,697 bytes, 88.5% roled, 733 OCR flags, 733 reviewed)
  - `041` Jonah (1,080 words, 2 batches, 8,007 bytes, 87.0% roled, 0 OCR flags)
  - `015` 1 Chronicles (15,943 words, 8 batches, 131,308 bytes, 91.8% roled, 351 OCR flags, 349 reviewed)
  - `016` 2 Chronicles (21,047 words, 11 batches, 166,970 bytes, 90.2% roled, 371 OCR flags, 363 reviewed)
  - `017` 1 Esdras (8,807 words, 5 batches, 68,788 bytes, 91.3% roled, 93 OCR flags, 89 reviewed)
  - `018` 2 Esdras (12,666 words, 7 batches, 101,347 bytes, 91.2% roled, 84 OCR flags, 84 reviewed)
  - `019` Esther (5,832 words, 3 batches, 44,394 bytes, 89.3% roled, 78 OCR flags, 78 reviewed)
  - `020` Judith (9,078 words, 5 batches, 68,496 bytes, 89.1% roled, 123 OCR flags, 122 reviewed)
  - `021` Tobit (5,448 words, 3 batches, 41,917 bytes, 86.7% roled, 27 OCR flags, 26 reviewed)
  - `022` Tobit (Sinaiticus) (7,230 words, 4 batches, 54,435 bytes, 86.5% roled, 3 OCR flags, 3 reviewed)
  - `023` 1 Maccabees (18,295 words, 9 batches, 147,424 bytes, 87.1% roled, 162 OCR flags, 162 reviewed)
  - `024` 2 Maccabees (11,850 words, 6 batches, 97,973 bytes, 89.6% roled, 21 OCR flags)
  - `025` 3 Maccabees (5,060 words, 3 batches, 40,002 bytes, 91.2% roled, 11 OCR flags)
  - `026` 4 Maccabees (7,878 words, 4 batches, 66,020 bytes, 88.3% roled, 29 OCR flags)

### Historical token usage
- **Observed spend:**
  - Pilot (`041`, `010` — 6 batches / 3,107 words): `280,406` total tokens (`176,038` in / `104,368` out).
  - Earlier Wave 1 (`001`–`005` — 62 of 63 batches / ~120k words): **`6,966,547` total tokens** (`3,746,428` in / `3,165,771` out / `54,348` cache read; ~`112k` tokens/batch). Batch `005_b0007` hit individual HTTP 429 quota on `Retry1`.
  - Model benchmark on `005_b0007` (113 sentences, 2,175 words): **`flash`** passed in **`131,862` tokens** (`79,793` in / `52,069` out; 1 initial error, 1 retry, 0 fallbacks, `89.75%` roled, median clause `5.0`). **`flash_lite`** exceeded the `500,000`-token budget on the single batch (with degenerate repeated `1s` tags observed in S711 preview).
  - Small-batch `flash_lite` benchmark on `011` (`011_b0000`):
    - `fl_600` (`461`w / `34` sents): exceeded the `200,000`-token budget.
    - `fl_1000` (`940`w / `70` sents): `148,931` tokens (`158.44`/w; `89,120` in / `4,889` out / `54,922` cache read), `18` initial errors (`25.71%`), `2` retries, `1` fallback, `68.94%` role-only agreement vs `flash` (split PPs, mis-tagged adjectives as `vc`).
    - `flash_1000` (`940`w / `70` sents): `88,199` tokens (`93.83`/w; `57,573` in / `30,626` out), `1` initial error (`1.43%`), `1` retry, `0` fallbacks.
    - **Conclusion:** Do **not** re-benchmark `flash_lite`. `model="flash"` at `batch_words=2200` is both far cleaner and ~2.9× more token-efficient per word than `flash_lite` at `bw=1000`.
  - Restart Waves 1–2 (`005_b0007` + `006` Joshua + `008` Judges — 17 batches / 32,323 words): **`1,874,992` total tokens** (`1,034,337` in / `840,655` out; ~`110k` tokens/batch, 6 targeted retries, 0 fallbacks):
    - `005_b0007` (`flash`): `131,862` (`79,793` in / `52,069` out, 1 retry, 0 fallbacks)
    - `006` Joshua (7 batches): `856,273` (`460,283` in / `395,990` out, 3 retries, 0 fallbacks)
    - `008` Judges (Alexandrinus) (9 batches): `886,857` (`494,261` in / `392,596` out, 2 retries, 0 fallbacks)
  - Restart Wave 3 (`011` 1 Kingdoms — 10 batches / 19,697 words): **`1,088,911` total tokens** (`592,061` in / `496,850` out; **`55.28` tokens/word**, 2 targeted retries, 0 fallbacks).
  - Restart Wave 4 (`012` 2 Kingdoms — 10 batches / 17,659 words, `concurrency: 2`): **`989,315` total tokens** (`529,906` in / `459,409` out; **`56.02` tokens/word**, 1 targeted retry, 0 fallbacks).
  - Restart Wave 5 (`013` 3 Kingdoms — 11 batches / 20,241 words, `concurrency: 2`, OCR flags on): **`1,323,610` total tokens** across two sessions (`413,631` for `b0000`–`b0003` on 2026-12-28 + `909,979` [`492,241` in / `417,738` out] for `b0004`–`b0010` on 2026-12-29; **`65.39` tokens/word**, 6 targeted retries, 0 fallbacks, **`1,025` OCR flags**).
  - Restart Wave 6 (`014` 4 Kingdoms — 9 batches / 18,303 words, `concurrency: 2`, OCR flags on): **`1,143,677` total tokens** (`570,256` in / `573,421` out; **`62.49` tokens/word**, 3 targeted retries, 0 fallbacks, **`733` OCR flags**).

### Active LXX assignments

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
- **Policy (supersedes older OCR/Bible Hub/PDF rules):** Use pinned Wong (`LXX-Swete-1930`, `.generate-cache/lxx-syntax/wong/`) as primary comparator and Jasinski (`LXX-Swete`, `.generate-cache/lxx-syntax/jasinski/`) where available. Skip routine Bible Hub checks, PDF scans, and separate OCR review gates; delegate linguistic checks and targeted retagging to inexpensive workers. Preserve `010` Ruth 1:2 regression and `010`/`041` historical pilot chunk boundaries.

### Historical session (2026-12-29, Codex)
- `gpt-6-luna` via Codex CLI. Cumulative usage over 151 slices including any in-progress retries = **21,435,178** tokens (no session cap). 177 retries, 64 fallbacks, 7445 new OCR flags.
- OCR used 11,371,500 tokens for 8,627 reviewed flags, plus 309,657 words screened. Review decisions are tracked. Older correction candidates await application and retagging.
- Cross-check against [Christoph Jasinski’s edited Swete](https://github.com/sleeptillseven/LXX-Swete/tree/b54817435e4de153d045fd418385843b1bc716fa) ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), derived from First1KGreek. Aligned verse comparisons found 265 proposed forms alone and 26 original forms alone. Check the latter against print before further changes. 27 ambiguous and 302 unmatched. See ocr_review.jasinski_comparison for verse keys. Coverage is partial.
- Paused after slice 151. No workers or claims. Compare Swete texts for omissions before resuming syntax. Do not launch the old supervisor unchanged. Uncapped session, slice 151 (2 worker results recorded). Partial: none. Unstarted: 20. Next: 039_b0000, 040_b0000.
- Completion rate 469,675 / 598,228 words (78.5%), 37/57 books.

### Previous session (2026-12-29, Flash)
- **Syntax session spend:** `1,928,627 / 2,000,000` tokens (`96.4%` of cap; `014` complete `1,143,677` + `015` slices 1–3 `b0000`–`b0005`: `255,104 + 257,370 + 272,476` = `784,950` [`418,659` in / `366,291` out], `4` retries, `0` fallbacks, `288` OCR flags). Stopped cleanly before `015` `b0006`–`b0007` (`71,373` remaining < `135k` per-batch estimate).
- **OCR + post-OCR review pass (`489,098 / 500,000` tokens):**
  - Pre-triaged `013` (`1,025` flags) and `014` (`733` flags) via `scripts/generate/lxx-ocr-triage.ts`.
  - Reviewed top `500` priority flags via `scripts/generate/lxx-ocr-review-workflow.py`: `014` (`300/733`, `229,770` tokens: `293` fix, `3` keep, `4` uncertain) and `013` (`200/1025`, `103,397` tokens: `198` fix, `1` keep, `1` uncertain).
  - Applied `458` validated `textCorrections` (`180` pairs / `142` verses in `013`; `278` pairs / `208` verses in `014`) in `src/io/lxxManifest.ts` and regenerated `public/lxx-morph/{013,014}.json` + `src/io/lxx-glosses/` (`+149` annotated words in `013` -> `97.7%`; `+259` in `014` -> `98.5%`).
  - Re-tagged all `92` Bucket A sentences (`50` in `013`, `42` in `014`) whose word counts/boundaries changed (`155,931` tokens via `scripts/generate/lxx-ocr-retag-workflow.py`) and recompiled `013` (`20,230w`, `88.9%` roled, `3,420` clauses, `0` fallbacks) and `014` (`18,294w`, `88.5%` roled, `3,121` clauses, `0` fallbacks).
  - Bumped `LXX_TOKENIZATION_REVISION = 'lxx-syntax-2'` (`src/io/lxxBooks.ts`, with `'lxx-syntax-1'` fallback in `src/io/sources.ts`) and `CORPUS_CACHE in src/sw.ts` (`src/sw.ts`) so updated syntax loads cleanly on tap.
  - Fixed Hebrew gloss rendering (`src/ui/TokenSpan.tsx`, `src/styles.css`) so English glosses are space-separated without maqqef in `gloss` mode and properly isolated/padded in `both` mode.
- **Status:** `014` (4 Kingdoms) **complete & compiled**; `015` (1 Chronicles) partial `6/8` batches checkpointed (`288` OCR flags in `scripts/generate/lxx-ocr-flags/015.json`). The subsequent Codex session finished both batches.
- **Completion rate:** `231,666 / 598,265` words compiled = **`38.7%`** (`13/57` books).

### Previous session (2026-12-29)
- **Session spend:** `909,979 / 1,122,357` tokens (`81.1%` of dynamic 80% cap; `b0004`–`b0010` completed in 4 slices: `260,606 + 274,478 + 269,692 + 105,203`).
- **Status:** `013` (3 Kingdoms) **complete & compiled** (`20,241` words, `88.9%` roled, `3,420` clauses, `0` fallbacks, `156.2 KB`) with **`1,025` OCR flags** in `scripts/generate/lxx-ocr-flags/013.json`. Stopped before `014` (`9` batches would exceed remaining `212,378` headroom).
- **Completion rate:** `213,383 / 598,265` words compiled = **`35.7%`** (`12/57` books).
- **Next session:** starts at `restart_waves[0] = ["014"]` (4 Kingdoms, est. 9 batches / `18,303` words) at `concurrency: 2`.

### Previous session ended (2026-12-28 / 2026-12-29)
- **Session spend:** `1,402,946` total tokens (`012`: `989,315` + `013` partial 4/11: `413,631`) vs `6,000,000` cap.
- **Status:** session ended early after `013` Wave 2/6 (`013_b0000`–`013_b0003` checkpointed, `320` OCR flags aggregated in `scripts/generate/lxx-ocr-flags/013.json`). Do **not** compile `013` yet.
- **Next session:** rerun `restart_waves[0] = ["013"]` at `concurrency: 2` — cached chunks `b0000`–`b0003` are skipped automatically, resuming at `b0004` (`7` batches / `13,485` words left).
- **Completion rates:** `013` = `6,756 / 20,241` words (`33.4%`); LXX corpus tagged (compiled + partial) = `199,898 / 598,265` words (`33.4%`); LXX corpus compiled = `193,142 / 598,265` words (`32.3%`, `11/57` books).
- **Detecting progress after a cutoff:** compare `ls .generate-cache/lxx-syntax/chunks/<work>/ | wc -l` against `est_batches` in `scripts/generate/lxx-syntax-progress.json` (next 027_b0008, 027_b0009). A book is complete only when all its batches are checkpointed; rerunning the same wave automatically skips cached chunks.
- **OCR flags & separate review track (`ocr_review`):** from wave `013` on, the syntax tagger emits optional `ocr` replacement candidates per sentence (`012` and earlier books have none). After each wave run `npm run generate:lxx-syntax:ocr-flags -- <works>` and commit `scripts/generate/lxx-ocr-flags/*.json`. Each book in `completed_works` in `scripts/generate/lxx-syntax-progress.json` also carries an `"ocr_review"` status (`"pending" | "flagged" | "reviewed"`), plus a top-level `"ocr_review"` summary, so OCR verification, `textCorrections`, and post-correction gloss/syntax review can be performed on a separate pass from syntax tagging.
- **Checkpoints:** committed and pushed after each compiled wave; if a session dies mid-wave, chunk files in `.generate-cache/lxx-syntax/chunks/` survive locally — rerun the same wave to resume.

### Remaining work & exact restart steps
See the progress table under "Active LXX assignments" above, then run `python3 -B scripts/generate/swete_wave/wave.py status` for work in flight. The procedure is in `scripts/generate/swete_wave/README.md`.

### Cold-session restart prompt (agent-agnostic)

Paste the block below into any AI agent session. The older session notes above are history: a new session does not need to read them.

````markdown
Continue v1.2.1 in the GNTReader repository: follow "v1.2.1 plan" in `docs/restart.md`, which holds a prompt for each open item. LXX tagging and its QC are finished; the tagging rules below apply only to new corrections
(`/Users/hutima/.gemini/antigravity/scratch/GNTReader`, branch `main`; commit and push straight to `origin/main`).
Everything uses ordinary shell commands, so any agent can do it. You are the only lead agent.

## Start (read only this much; do not explore the rest of the repository)
1. Read `AGENTS.md` and all of `scripts/generate/swete_wave/README.md`.
2. Run `git status -sb`, `git log -n 5 --oneline` and `python3 -B scripts/generate/swete_wave/wave.py status`.
   Files on disk are authoritative. Uncommitted text, morphology or gloss changes are an open wave: finish it, never discard it.
   Work in flight is in `.generate-cache/`, on this Mac only (not in git). Never delete it. Never run `resume_luna.py`.

LXX syntax release and its QC are complete on main (v1.1, 2026-12-30, cf10854): all 57 works, 601,565 words. Tags are automated and provisional. Leftovers are under "v1.1 QC results" below.
v1.2, LXX glosses that follow the morphology, has a first version (see "v1.2" below), checked in a browser. Next: v1.2.1 (see "v1.2.1 plan" below).
Do not repeat the initial tagging, the QC plan, or `wave.py reuse` for a finished wave.

## Cache hotfix and deployment checks (688cf84, 2026-12-30)

The hotfix passed the production build, lint, typecheck, 73 Python and 289 Vitest tests. Confirm the latest Pages deployment separately. GitHub reported Actions runner delays during release. Check the current run and the published service worker before attributing stale content to the reader.

1. In an existing installation, open Settings online, check for an update and accept it. Reopen a previously saved LXX chapter. Confirm the XML, morphology and syntax URLs use the book’s digest version and that syntax appears. Compare with a fresh installation.
2. Confirm a previously cached chapter still opens offline. A fallback is not evidence of the new release. Reconnect and restart to retry an incomplete download. Use Clear cache & reload only online as a last resort. It also removes normalized chapters.
3. Keep the FL-009 tests. Rebuild after changing files. Bump the tokenization revision for parser or alignment changes that leave data files unchanged. Preserve the waiting-worker policy.

## v1.2.1 plan (user, 2026-12-30)

Three independent items. Budget (user): work may pass 75% of the five-hour limit only until the reset at 22:40 on 2026-12-30, because that reset was minutes
away, with at most 2 agents at once, lead included. After the reset, up to 3 agents, and the 75% cap applies again: at 75% start nothing new and save state. Workers do not commit, push, switch branches or start other agents: the lead reviews, runs
`scripts/generate/swete_wave/verify.sh` to ALL GREEN, checks a real browser at phone and desktop size, commits named files and pushes to `main`.

| Item | Files | Status |
|---|---|---|
| A. Transliteration in the word panel | `src/ui/DetailPanel.tsx`, `src/io/transliterate.ts` (new), its tests, ADR-0001 amendment | live, ddd1f19 |
| B. Full-screen book and chapter selector | `src/ui/BookPicker.tsx`, picker rules in `src/styles.css`, its tests | live, 1ed37de |
| C. Corrections saved in the LXX text files | `public/lxx/`, `src/io/lxx*.ts`, `scripts/generate/`, fingerprints, LXX tests | live, c837624 |

**Done and deployed 2026-12-30. Do not repeat it; the prompts and facts below are history.** What to know from it:

- `public/lxx/*.xml` holds the final text. Edit it with `scripts/generate/lxx_text.py` (`show`, `set`, `insert`), or in a wave with `patch.py`. Every
  difference from the scan is listed in `scripts/generate/lxx-scan-corrections.json`; nothing replays it.
- All 57 books were recorded before and after: 29,766 verses with the same words, parsings, glosses and tags. 25 verses lost an invisible trailing space.
  Regenerating morphology, glosses and syntax from the new XML gives the same files, except that `generate:lxx` labels four words of `004` 34:1 `high` or `medium` instead of `reviewed`.
- Checked in a browser from the previous version: the update installs, chapters it saved open offline, and there are no GitHub requests. Until a reader accepts
  the update, the old version shows "Stale Greek transcription correction" for a book it had not saved; saved chapters open.

### Prompt A: transliteration

```text
In /Users/hutima/.gemini/antigravity/scratch/GNTReader, make the heading of the word detail panel (src/ui/DetailPanel.tsx, .detail-surface) read
"[Greek word] — [transliteration]", for example "ἀπέθανεν — apethanen". Transliterate the word as printed, not its lemma.
Greek (NT and LXX): generate it in a new pure function in src/io/transliterate.ts, in the SBL general style: ē and ō for η and ω, rough breathing h
(ὁ ho, ῥ rh), ch ph ps th x, γ before γ κ ξ χ is n, υ is y except in diphthongs (au eu ou ui), no accents, iota subscript dropped, capitals kept,
elision mark kept, final sigma s. Reuse what fits in src/io/lxxGlosses.ts without changing its output. Hebrew: show token.transliteration when the
source has one; otherwise show the word alone, with no dash. Remove the separate Transliteration row where it only repeats the heading; keep the lemma's
Strong's transliteration for Greek. The transliteration is smaller and muted, wraps on a 375px screen, and stays readable to screen readers (lang attributes).
ADR-0001 says transliteration is never generated: add a dated amendment in docs/adr/0001-day-one-decisions.md and correct the comment in DetailPanel.tsx.
Add unit tests. Touch only these files. Run typecheck, lint and your own tests. Do not commit, push or start other agents. Report in under 150 words.
```

### Prompt B: book and chapter selector

```text
In /Users/hutima/.gemini/antigravity/scratch/GNTReader, turn the book and chapter selector (src/ui/BookPicker.tsx) into a full-screen page instead of a
bottom sheet, at every screen size. It fills the viewport (100dvh, safe-area insets) with no backdrop, rounded sheet corners or grabber, and no swipe to close.
A header stays visible while the grid scrolls: title, the back link on the chapter step, and on phone-sized screens (below 768px) an explicit Close button,
at least 44px, labelled "Close book picker". Keep a close button on wider screens too. Escape closes it, focus moves in on open and returns to the button
that opened it, and Tab stays inside. Keep the three editions, current-book and current-chapter highlights, chapter labels, one-chapter
books going straight to the text, and scroll reset between steps. Do not change the other sheets, useSheetDrag or shared .panel-sheet rules: add new class names.
Update the sheet list in CLAUDE.md, since the selector no longer uses useSheetDrag. Add tests, and update old ones only where this change is intended.
Touch only these files. Run typecheck, lint and your own tests. Do not commit, push or start other agents. Report in under 150 words.
```

### Prompt C: corrections saved in the text files

```text
In /Users/hutima/.gemini/antigravity/scratch/GNTReader, the reader applies 19,839 text corrections, 24 restored verses, 2 relabels and the opening
typography from src/io/lxxManifest.ts to the scanned XML on every load. Save the result into public/lxx/*.xml and stop doing it at runtime.
1. First record what the reader produces for all 57 books: every verse label, displayed text, heading, word, lemma, parsing and syntax tag.
2. Write the corrected text into the XML with a script. Keep notes, structure and attribution. Record the change in each TEI header if it has a place for it.
3. Move the correction list out of the app to scripts/generate/ as a record of the differences from the scan. The original scan stays in git history (912e2fa).
4. Recompute the verse fingerprints in public/lxx-morph, public/lxx-syntax and src/io/lxxContextGlosses.json by script. No tag, parse or gloss may change. No retagging.
5. Remove the runtime corrections from src/io/lxx.ts, and update the generators, wave tools, their README and tests. Future fixes edit the XML directly.
6. Rerun step 1. Every book must match exactly, or do not ship. Check that an installed older version updates cleanly and that saved chapters still open.
```

Facts for item C, checked 2026-12-30:

- **Remove the GitHub fallback.** `loadLxxBook` in `src/io/sources.ts` loads `public/lxx/<file>` first and falls back to the uncorrected First1KGreek scan. The manifest gives
  55 of the 57 works a GitHub path (all but `030` and Tobit Sinaiticus), and `src/sw.ts` caches those URLs. Point every `swetePath` at `public/lxx/`.
- **The generators read the scan, not `public/lxx/`.** They call `fetchPinned('swete', ...)`, cached in `.generate-cache/swete/`. The 55 files are byte-identical to
  `public/lxx/` today, so after the change only `public/lxx/` may be read. `lxx-syntax-extract.ts`, `lxx-ocr-triage.ts` and `swete-export.ts` build the cache path themselves.
- **Fingerprints hash the uncorrected verse text** (`lxxVerseFingerprint(text)`), so all of them change. `editionText.text` then equals what is displayed and `display` goes away.
- **Order at runtime:** opening typography (first verse of chapter 1; also called in `VerseView.tsx`), then the correction pairs, one `replace` each, in order. 367 verses have a pair that
  edits an earlier pair's result, so save the final text and never replay pairs. Restored verses and the relabels in `src/io/lxx.ts` move into the XML as `div` elements.
- **Verse text drops `<note>` elements and joins whitespace.** Notes and page breaks sit inside verses, so write corrections without losing them.
- **Release:** bump `CORPUS_CACHE` in `src/sw.ts` (now `corpus-v52`). File digests in the URLs change by themselves. The `lxx-corrections` chunk rule in `vite.config.ts` goes.
- **Helpers (this Mac only):** `corr.ts` counts corrections and `mg.ts` / `mgall.ts` print glosses, in `.generate-cache/lxx-syntax/qc-tools/`; run them with `npx vite-node`.

## After v1.2.1: refine tags, morphology and glosses (user, 2026-12-30)

Start only when all three v1.2.1 items are live. Use spare tokens, but only **up to 75% of the five-hour limit**: at 75% save state and stop. Work on the cheapest, surest gains first, in small batches, each checked, committed and pushed:

1. **Words without morphology or a gloss.** 2,642 words, most in `001`, `008`, `014`, `004` and `012`. Many are scan errors: compare the verse with Wong and Jasinski, correct the
   XML in `public/lxx/`, then add safe forms to `scripts/generate/lxx-reviewed-forms.json`. Leave forms with several possible parsings unless the sentence settles them.
2. **Low-confidence morphology.** 5,261 words are marked low confidence. Confirm or correct the frequent forms first.
3. **Syntax tags.** Read the unread `tag_lint.py` flags, worst books first: `015`, `025`, `017`, `024`, `018`, `016`. Many are valid; read before changing. Fix single sentences with
   `settag.py` or `splitclause.py`. 65,757 words have no clause or role; most are connecting words left untagged on purpose, so check only content words among them.
4. **Old data errors.** One verse without morphology in `028` and the stale lexicon counts were fixed on 2026-12-30, the duplicate Ecclesiastes labels (`030`) on 2026-12-31 (see
   "Verse labels" below).

**Progress (2026-12-30, after v1.2.1).** Of the 2,709 words without a grammar entry, 2,325 read exactly as in Wong: the text is sound and only the entry was
missing, so no text edit or retagging is needed. They are 1,643 forms in 7 batches of 260. Two workers parse each form independently (`brief.md`), and `merge.py`
accepts only what both agree on (86% of forms; none of 44 read by the lead was wrong). Accepted forms go to `scripts/generate/lxx-gap-forms.json`, which the
generator uses last and marks `medium`. Do not put them in `lxx-reviewed-forms.json`: that file overrides entries that exist (1,445 words when tried).

- All 7 batches are done: 2,060 words added, 649 still have no entry. Those are forms the two workers skipped or read differently, new lemmas, and words that differ
  from Wong; `merge.py` lists them. They need a person or a better witness, not another run.
- How a batch is applied: put `aN.tsv` and `bN.tsv` in `.generate-cache/lxx-syntax/qc-tools/v122/` (this Mac only), run `merge.py THAT_FOLDER N 30 --write`, then `generate:lxx`,
  `generate:lxx-glosses`, extract and compile. Check with `cmp.py` against a copy of `public/lxx-morph` that only empty words changed and that `public/lxx-syntax` did not.

- **Low-confidence words (step 2), started.** The 2,802 of 5,261 that are not names are parsed per occurrence by two independent workers in
  `.generate-cache/lxx-syntax/qc-tools/v122/low/` (`brief.md`, `in0`-`in10.tsv`, answers `aN`/`bN.tsv`). `mergelow.py 0,1,2 --write` puts what both agree on in
  `scripts/generate/lxx-low-parses.json`; the generator uses it only in place of a `low` entry. Then regenerate and compare as above.
  All 11 batches are applied: 1,963 confirmed, 706 corrected, 133 left low (skipped, read differently, or a lemma new to the data). The 48 corrections sampled by the lead read correctly.
  The low-confidence names are done too, by printed form (1,249 forms, 2,459 places; `names/` beside `low/`: `build.py`, `brief.md`, `mergenames.py`). 2,287 places changed, only low-confidence names. An
  indeclinable name takes its own form as lemma; an accented spelling already in the data is reused. Left low: 24 letter names in Lamentations, 12 forms the lead dropped, and those skipped or read differently.

**Tag warnings (step 3), worst six books done.** `015`-`018`, `024` and `025`: 718 flagged sentences, 71 plain name lists skipped, 647 read by one worker each and every change read by the lead. 253 changed (669 words with
another role). Remaining flags there were read and are lists, headings or defensible. Articles before participles were later read one by one (2026-12-31): each takes the role of its phrase, except 24 doubtful ones in 23 sentences
(`003` 796; `004` 1076, 1588; `005` 314, 411; `027` 2832-2846, 2975, 3009-3032; `028` 365; `034` 841, 1460; `035` 360). Tools and answers:
`.generate-cache/lxx-syntax/qc-tools/v122/tags/` (`brief.md`, `apply.py`, tags from before in `chunks-before`). Second round, the other books: 895 sentences read (`in4`-`in9`), 382 changed (855 words with another role). The lead read all changes in
parts 5, 6, 8 and 9 and a third of those in parts 4 and 7 (`001`, `002`, `019`-`029`). `confined.py 4 5 6 7 8 9` shows that nothing outside the sentences read changed. Third round
(2026-12-31): the 668 "looks like a list" flags. 50 were plain name lists; two workers read the other 618 (`brief2.md`, `in10`, `in11`), the lead read the changes, dropped 5 and repaired 3; 287 sentences changed
(523 words with another role), nothing outside the sentences read. No unread flag of this kind is left; most changes make "there is" a `v` and a verbless predicate a `p`.

**Strong's lookup alphabet rail (user request), done.** `src/ui/AlphaRail.tsx` is shared by the Lexeme search and all three Strong's lists.

**BSB reverse interlinear (user request, 2026-12-30), done.** English edition, Gloss mode. `scripts/generate/bsb_interlinear.py` writes `public/bsb-interlinear/CODE.json` from the
publisher's table (`.generate-cache/bsb/bsb_tables.tsv` on this Mac; see `docs/data-sources-and-licenses.md`). Its English was compared with the BSB text the app shows in 127 chapters from all 66 books:
3,049 verses, no differences. Tapping a phrase opens its word: the file gives each word's place in the original verse, and `src/io/bsbWordMatch.ts` aligns that verse with the
chapter the app loads, so no MACULA Hebrew download is needed to generate it. Sampled: 16,346 NT words 99.5% found, 11,358 Hebrew words 99.96%. Browser tests of chapters other than John 1 and Genesis 1 need the
service worker blocked and `/gnt/` and `/ot/` answered with 404, because the local preview answers missing files with the app page.

**Panel pulldown (user request), done.** Sheets drag by their whole top strip (`DRAG_ZONE` in `useSheetDrag.ts`), tested with real touch events on all four sheets.

**English chapter counts, done.** `bookInfo(…, 'bsb')`: Joel has 3 chapters and Malachi 4. The book picker still opens the original-language edition when it is used from English; ask the user before changing that.

**Verse labels (2026-12-31).** Ecclesiastes now has Swete's labels: checked in the print (vol. II, pp. 481-505; Wong agrees in all 8 places), no word changed, 67 words gained grammar data and syntax. Comparing every
book that could be matched with Wong's labels showed more, **none of it changed yet**:
- **Wisdom (`033`): chapters 15-19 are labelled 16-20.** The print (p. 634) has XVI 5 where the app shows 17:5. The fix touches the XML, `chapterLabels` in `lxxManifest.ts`, and the morphology and syntax keys.
- About 200 pieces of text stand one verse off (roughly 2,400 words, most in Sirach, Esther, Isaiah, Wisdom and 2 Chronicles), and a few labels are misread (2 Chronicles 4:220 and 17:111, 1 Esdras 5:145).
  Wong was right in all 8 Ecclesiastes cases, but check the print before changing others. Lettered verses (3 Kingdoms 2:35a, Esther, Proverbs) differ by design; leave them.
- Tools on this Mac: `.generate-cache/lxx-syntax/qc-tools/v122/labels.py` (`030=Ecc`), results in `labels/`, and `labels/r.swift`, which turns a page of the Swete PDFs into an image.

**Verse labels, the other books, done (2026-12-31, e915995, 66c30f3).** 219 verse breaks in 34 books now stand where Swete prints them, nearly all read on the page; Wisdom 15-19 is no longer 16-20.
No word was added, lost or moved; three scan errors were corrected.

**Dictionary (user requests, 2026-12-31), done.** LXX + NT and Strong's lists load in chunks (`src/ui/ChunkedList.tsx`). A row is one word, e.g. "G3056 λόγος (Both) - word", and opens in its own window
(`src/ui/GreekEntryModal.tsx`). `src/io/greekHeadwords.ts` joins entries: spellings that differ only in accent, breathing or a variant ending are one row, except the reviewed list `DIFFERENT`; two Strong's
numbers are always two rows (user rule); different meanings of one row are shown together ("sinful; sinner"). Short glosses are the 4th field of `public/wordstudy/greek-lexicon-v1-*.json` (TBESG, then
the commonest LXX gloss, then the NT gloss; exceptions by hand in `scripts/generate/nt-short-glosses.json`). 447 missing LXX glosses were written by a model and read by the lead.

**Tag contradictions (2026-12-31), done.** The tree builder found 188 sentences where a preposition or article and its noun, or two finite verbs, had tags that cannot both be right. Two workers read them, the
lead read every change: 148 sentences changed, 324 words in 150 verses have another role, nothing outside them. The 43 left are mostly wrong parsings with right tags (ὄψει as a verb, ὄφελον):
`.generate-cache/lxx-syntax/qc-tools/v122/morph-questions.txt`; 30 doubtful lemmas are in `lemma-questions.json` beside it.

**Parsings and dictionary forms (2026-12-31), done (6b74633).** Of the 43 parsings and 30 forms listed above, plus the same errors found elsewhere: 186 words corrected in `scripts/generate/lxx-corrections/`, 88 of them names filed
under a common word or the reverse (frankincense as Lebanon); six sentences retagged. Judged from the verse and the spellings in the corpus; Wong, Jasinski and other editions were not consulted. Open: Sirach 50:8 `λιβάνου`
(Lebanon or frankincense), 1 Kingdoms 23:15 and 23:19 `καινῇ`. `κατασυριεῖ` as `κατασύρω` (Daniel OG 11:26) is the least certain correction.

**Dictionary merges (user request, 2026-12-31), done (929dc19, 42589e2).** 15,933 rows are now 15,792. `SAME` in `src/io/greekHeadwords.ts` lists the reviewed pairs: capitals, ει/ι, doubled letters, and 16 names with two Greek
spellings (Σαδούχ is Zadok). "NT identity unresolved" shows only when the row has no NT word. Kept apart on purpose: Abram and Abraham, Sarai and Sarah, names that only look alike. Name variants were compared with NT names only;
LXX names that vary among themselves (Ἁσώρ, Ἁσόρ) were not reviewed.

**Clause linking (2026-12-31), done.** `trees/clause.py` scores it by type. Verbs on the right head, measured against MACULA's Greek NT trees:

| Text | Before | After | Without the mark before a quotation, as in Swete |
|---|---|---|---|
| Matthew, Mark, Luke, Acts (tuning) | 83.6% | 85.3% | 82.6% to 85.0% |
| John (scored only) | 82.1% | 82.9% | 81.5% to 82.8% |
| Romans, 1 Corinthians, Ephesians, James, 1 Peter, 1 John (scored only) | 74.8% | 76.5% | 74.6% to 76.3% |

All words: 89.8% to 90.2%, 90.4% to 90.7% and 84.7% to 85.2%. New random LXX sentences, judged once by the lead, not by a person:

| Book | Clause links right | Other links right |
|---|---|---|
| 1 Kingdoms | 39 of 44 (89%) | 245 of 250 (98%) |
| Ezekiel | 28 of 34 (82%) | 271 of 274 (99%) |
| Psalms | 32 of 36 (89%) | 206 of 212 (97%) |

After that a rule for "because A, therefore B" (`ἀνθ᾽ ὧν … διὰ τοῦτο`) was added; it changes 14 LXX sentences, all read: 13 right, Ezekiel 13:8 (no verb in the main clause) still wrong. More rules of this kind gained less than 0.1 points each. What is left is mostly MACULA's own conventions
(verbs without a connective), wrong tags, and "those who say, The Lord says". All 38,404 sentences give one valid tree; the export was rewritten and read back.

**English for the books the BSB lacks (user request, 2026-12-31): researched, nothing added.** Best candidate: World English Bible with Deuterocanon (eBible.org, public domain; altered text may not carry the name). Greek Esther fits Swete
better in Brenton. eBible's Brenton appears to print the KJV text in its Apocrypha (Tobit 3 compared). Nothing free was found for the Old Greek of Daniel, Susanna and Bel, or for Tobit in Sinaiticus; Psalms of Solomon would need Gray
1913. Sirach 30-36, Greek Esther and Susanna need a verse map. Needs the user's decision: a download, and a change to ADR-0001, which allows only the BSB and ASV.

**English, layout and trees (2026-12-31, all live unless noted).**
- Hebrew words in Greek letters are glossed from their Strong's entry and linked both ways. Psalm 119 has its letter headings in all three languages. Daniel and Bel (Theodotion) have their last pages again, from the scan.
- The page no longer moves while a finger or a momentum scroll is running. The user confirmed the Psalm 119 jump is gone.
- English for the 22 Greek only books: `docs/plans/english-deuterocanon.md`. 16 from the World English Bible, 6 machine translated with a floating warning. English books open at their first verse.
- Lines and paragraphs of the Greek text: `scripts/generate/lxx_layout.py`, `src/ui/greekLayout.ts`. Lines are Swete's own (`<l>`); where he prints prose but the World English Bible sets poetry (Prophets) and in Baruch 3:9-5:9, `cut()` breaks at
  punctuation (2,071 verses; score it with `.generate-cache/english/lines_test.py`). ¶ and § in Swete mark gaps in a manuscript, not paragraphs. The user wants more breaks where they make sense, but glosses come first.
- Trees, fifth version (local only): a second subject or object joins the first one. Words on the right head: John 90.7 -> 90.8%, six letters 85.2% unchanged to one decimal; words placed by fallback in the LXX 11,263 -> 8,555.
- ScriptureDiagrammer trial, in the local copy `../ScriptureDiagrammer-trial` (never push): 20 of 57 works, every sentence imports, no validator error, no crash in five diagram modes. 4 sentences lose 1-4 words in the import: a
  coordinated prepositional group with a bare preposition as second member. Reported in ScriptureDiagrammer, `docs/lowfat-import-lost-words.md`; our exporter (`trees/lowfat.py`) could also avoid the shape. Nobody has looked at the diagrams on screen.
- Stray scan marks are gone from 36 verses (user's go-ahead for clear scan damage only). After a text edit, reviewed parsings and glosses must follow the verse: `lxx-openlxx-fallback.json` and `lxxContextGlosses.json` are keyed by the
  verse's fingerprint, `lxx-low-parses.json` by word position. Compare `public/lxx-morph` before and after. Use `wave.py resume` with a backup made before the edit, not `start`, which replays old repair plans.
- Syntax tags: three grammar checks (`trees/suspect.py`, `cross.py`, `nopred.py`) found almost no real error in the samples read. More tag work needs reading, not checks.

**Done later on 2026-12-31.** All World English Bible books are linked to their Greek words (024 and 026 last). English and Greek poetry, psalm titles and stanza gaps: see below. 545 of the 574 words without a grammar entry have one, and
21 pairs of name spellings are joined in the dictionary; ChatGPT parsed them (`docs/review/`, pull requests 72 and 73), an agent applied them through `scripts/generate/lxx-corrections/`. ScriptureDiagrammer (glosses, English, search, discourse mode; split view and compare are missing) reads `public/lxx-trees/`, `lxx-verse-map.json` and `english-lxx/`; the 95 MB `lxx-lowfat/`
is gone. After any change to parsings or glosses run `trees/lowfat.py` (local), `publish-lxx-trees.ts` and `lxx_verse_map.py`, and check that the map did not move: it learns from the lemmas.

**Next.** (a) The doubtful parsings were read again (2026-12-31): 21 words decided in `scripts/generate/lxx-corrections/`, Job 13:20 χρήσῃ kept as χράομαι. Ten `UNSURE` words stay open, because the verse does not settle them: Joshua 15:4 Σελμῶναν, 1 Kingdoms 1:1 Ἠλείου, 2 Kingdoms 3:15 Σέλλης, 3 Kingdoms 4:14 Μααναιεῖον, 4 Kingdoms 22:3 Ἐλίου, 1 Esdras 5:20 Χαδιάσαι and 5:53 χάρα, 4 Maccabees 15:4 τα, Job 41:20 σφυρά, Wisdom 17:21 ἐπέτατο. Do not read them again without a new witness. (b) Syntax: 181 of the 184 fixes in `docs/review/lxx-syntax-flags-answers.tsv` are applied, and 017/205 after them; of the 38 `unsure` rows 12 are decided (`015` 649, 1009; `017` 59, 307, 435; `024` 407, 448; `025` 106, 108, 125, 152, 205; tags from before in `.generate-cache/lxx-syntax/doubtful-cases-backup/`). The other 26 and 016/515 were read and left: damaged text, lists, or two readings equally good. Left unread: 015/836. Open: about 211 articles before a participle are tagged v in its clause (most in 005, 004, 006, 027, 034, 003);
elsewhere such an article has the role of its phrase. No rule fits, they need reading. Second round (2026-12-31): `tag_lint.py` flagged 1,644 sentences in all books. 1,245 were read (59 verbless lists skipped, the rest read before), 345 corrected. Lists, answers, backups and the tools `apply.py` (writes fix rows into the chunk files) and `scope.py` (compares the trees) are in `.generate-cache/lxx-syntax/flags-round2/`. The remaining flags are lists, headings or defensible: do not read them again. (c) Eight scan errors are fixed. Six more (Judges 3:31 ἄνδρας and 9:33 ἂν εὕρῃ, 3 Kingdoms 5:9 θέλημά μου and 12:24l Ἵνα, ἄρτους, Ezekiel 16:30 πόρνης) were best guesses and are now confirmed: Swete prints all six (read on the archive.org scan, vol. I pp. 483, 502, 683-684, 709, vol. III p. 412; `conjectures` in `lxx-scan-corrections.json`). Sirach 49:13 νέμουσιν is settled, do not change it: Swete prints it (vol. II, p. 749, read from the [scan](https://archive.org/details/oldtestamenting02swet/page/749/mode/1up)), Wong has it too, and Swete's note gives Νεεμίου as the reading of A and of a corrector of Sinaiticus. The English follows Νεεμίου ("Nehemiah"). The scans can be read in the browser without a download. They may be another printing than our source: in Judges 9:35 the scan of vol. I has Γάλα, in the text and in the note, where our file has Γάλααδ in both and Wong has it in the text. Left as it is. Three of the six are also the reading of the pinned scan (earlier Wong waves had changed them); a search for more words of that kind and for misplaced accents or breathings in all 57 works is done (23 words repaired). (d) In ScriptureDiagrammer: see its `RESTART.md`. (e) Verse map: the 228 unmapped English verses beside a mapped Greek one were read (51 Greek verses corrected). Doubtful: Greek Exodus 38:9 and 40:6, 3 Kingdoms 10:23, 2:46a-i (no English by design). The 236 unusually long or short verses are read too; Proverbs 17:12 keeps its English (a loose rendering of the same verse). The six machine-translated books are proofread (ChatGPT PR #75, `docs/review/lxx-machine-english-answers.tsv`; reviewed and applied except Psalms of Solomon 4:18 and Daniel 7:27). 17 verses are marked unsure there and unchanged. Its 13 SCAN? words are spelled the same way in Wong: do not change them without the printed page. Exodus 4:26, Deuteronomy 23:2, 23:12 and 25:16 and Psalms 43:8 and 54:6 have no Greek in Wong either (a separate digital edition), and Psalms 43:8 and 54:6 none in the pinned scan: not a loss.
Tools for browser checks and text edits: `.generate-cache/tools/` (`swipe.mjs URL REF PLAN MODE WxH`, serve `dist/` with `python3 -m http.server`). Usage limits for this work (user, 2026-12-31): the five-hour limit may be used up fully; start no new agent from 95% of the weekly limit and wrap up before it runs out; at most 3 agents.

**English poetry lines, done 2026-12-31 (04aebd0, c25de25, b993f00); how they were found:** The BSB chapters the app already loads (`bible.helloao.org`) mark the publisher's poetry: a verse part `{"text", "poem": 1 or 2}` is a line with its indent, `{"lineBreak": true}` a break inside a verse,
`{"type": "line_break"}` between verses a stanza or paragraph gap, and `"descriptive": true` a psalm title. `flattenContent` in `src/io/bsb.ts` drops all of it and joins the text. Keep the lines beside `editionText.text`, draw them with the existing `.poetry-line-N` classes,
and make sure chapters already saved on a device are read again. Isaiah 40, Obadiah and Psalm 23 were checked: all three have the marks. Gloss mode uses `public/bsb-interlinear/`, which has no line marks, so its lines must be matched by words.
Until then each verse of the English Psalms, Psalm 151, Odes and Psalms of Solomon starts a line (`greekBreak`). The World English Bible files also mark lines (`\q1`, `\q2`, `\b`) for the Greek only books.

**Poetry plan, points 1 to 3 done 2026-12-31 (4951429, a81f0c3).** Haggai and Ecclesiastes were read and stay prose (candidates in Ecclesiastes: 1:2-11, 7:1-12). Doubtful: Isaiah 21:11-13 and 23:1-2 are still prose. The plan was: Every verse group that the World English Bible sets as poetry has lines in the Greek (its Jeremiah 46-51 is 26-31 in Swete). But it sets few books of the Prophets as poetry; the BSB (`src/ui/ot-poetry.json`, public domain) sets more.
1. Add the BSB as a second witness in `lxx_layout.py`, for prose of Swete's only. Verses with lines, BSB against ours: Nahum 46/0, Zephaniah 52/0, Obadiah 21/0, Haggai 18/0, Habakkuk 54/19, Isaiah 1120/754, Jeremiah 622/484, Ezekiel 197/126, Amos 125/104,
   Ecclesiastes 82/33, Genesis 59/43, 3 Kingdoms 12/1, 4 Kingdoms 15/9, Judges 43/33, 2 Chronicles 9/3. Read Haggai and Ecclesiastes first: they may be better as prose. Map verses by meaning (`align`), since Jeremiah's chapters and some verse numbers differ.
   Not compared: Job, Psalms, Proverbs, Song of Songs, Lamentations (Swete prints their lines himself) and Daniel.
2. Psalms have lines but no stanza gaps. Rule to try: a gap after a verse that ends in διάψαλμα (70 verses), then the BSB's or World English Bible's stanza breaks (97 marks in its Psalms).
3. Psalm titles: set the title apart from the first line where verse 1 holds both (Psalm 22:1 is one line now).
4. The NETS Psalms (Oxford, all rights reserved) were read for comparison. They separate titles, leave a gap after each διάψαλμα and group verses in stanzas. Use them to check, but do not copy their text or their stanza divisions into the repository.

**Dictionary button and lexeme files (user request), done.** "Open dictionary" is on the search sheet above the first field. The five lexeme files are in the service worker's precache (ADR-0001 amendment); offline, the
lexeme list opens in about 0.5 s on this Mac, not measured on a phone.

**Stretch goal, not required: use the LXX in `hutima/ScriptureDiagrammer`.** That app imports nested MACULA Lowfat trees (`src/io/lowfat.ts`: word groups with heads and rules).
The LXX tags are flat, one clause and one role per word. Missing are phrase heads (which noun an adjective, article or genitive belongs to), prepositional phrases as units, and
how clauses nest. The cheap first step is a script, without model calls, that builds phrases from case agreement and prepositions and links clauses by conjunctions and relatives.
Try it on Ruth and Jonah, measure it by hand on about 50 sentences, and report the accuracy before going further. Do not change ScriptureDiagrammer without asking.

**Trial result (2026-12-31).** Rules only, no model calls: every sentence of Ruth and Jonah (207) becomes one valid tree. In 50 random sentences (721 words) judged once by the lead, 95.3% of words hang on the right
word: inside phrases 97.7%, a role on its verb 92.1%, one clause on another 88.9%. 31 of 50 sentences have no error. Relation names were not scored. Main causes: where a quotation starts and ends, causes
placed before their verb, apposition, and errors in the flat tags. Both books are simple narrative; expect less in poetry and the prophets. Script: `.generate-cache/lxx-syntax/qc-tools/v122/trees/`.
Nothing was changed in ScriptureDiagrammer; ask the user before going further.

**Tree rules, third version (2026-12-31).** The rules are now scored automatically against MACULA's Greek NT trees (`trees/gold.py`), because no such trees exist for the LXX. Words on the right head:

| Text | First version | Now | Sentences without an error, now |
|---|---|---|---|
| Matthew, Mark, Luke, Acts (used to tune the rules) | 83.7% | 89.8% | 41.6% |
| John (not used for tuning) | 86.1% | 90.4% | 47.2% |
| Six letters (not used for tuning) | 79.5% | 84.7% | 39.6% |

Relation names are right for 87-89%. Part of the rest is a difference in convention, so these figures are lower than a reader's judgement. Judged once by the lead, random sentences of 8-30 words:

| Book | Words on the right head | Sentences without a wrong head |
|---|---|---|
| Isaiah | 349 of 368 (94.8%) | 17 of 24 |
| Psalms | 231 of 239 (96.7%) | 18 of 22 |
| Jeremiah | 343 of 362 (94.8%) | 14 of 22 |

The error types seen there were then fixed where a rule could do it, so these samples are used up: judge new ones next time. All 38,404 LXX sentences give one valid tree. Weakest: which clause a clause hangs on
(74-85% against MACULA).

**Trial export (2026-12-31).** `trees/lowfat.py` writes the trees as MACULA (Nestle1904) Lowfat XML, the format that ScriptureDiagrammer's `src/io/lowfat.ts` imports. All 57 works are written and read back with every
word once and in order. Not tried in ScriptureDiagrammer itself: that needs a copy of it on this Mac, which the user has to agree to first.
Everything is in `.generate-cache/lxx-syntax/qc-tools/v122/trees/` (this Mac only; `NOTES.md`). ScriptureDiagrammer is unchanged.

## v1.1 QC results (2026-12-30)

All six steps of the QC plan below are done and live. Commits: fcae9c5 (hidden numbers), 39c1737 (wave 17), 9a9d6aa (older tags), d1c90d8 (Psalms,
wave 18), 69b98be (lexicon), cf10854 (grammar data and lint fixes). Left over, none of it blocking:

- **Morphology.** 2,642 words still have no entry: mostly scan errors inside words (`ἑματισμόν`, `δλτβασυαθ`), rare names, and forms with several
  parsings. They need a text check against Wong first. Safe forms go in `scripts/generate/lxx-reviewed-forms.json`, which survives regeneration.
- **Older tags.** `tag_lint.py` flags were read for `010`-`014`, `027`, `036`-`038` and `041` only. The highest unread rates are in `015`, `025`, `017`, `024`,
  `018` and `016`. Many flags are valid lists, so read each one before changing it.
- **Older data errors.** `swete_verify.py` reports duplicate verse labels in `030` (3 verses) and one verse without morphology in `028`.
- **Lexicon counts.** Refreshed 2026-12-30 with `npm run generate:lxx-crosswalk` (10 seconds). Run it again after any batch that changes morphology.
- Extracts in `.generate-cache` go stale when `generate:lxx` runs. Rerun `generate:lxx-syntax:extract` before counting anything from them.

## QC plan (2026-12-30, measured on 3de835b; finished, kept for reference)

1. **Hide stray numbers such as `(3)`.** They are the alternate verse numbers printed in Swete, 432 in 22 books (Sirach 248, 1 Esdras 46,
   Judith 47, Tobit 30; also `(??)` and empty `()`). Fix the display only: extend the local
   `stripLxxEditorialMarks` in `src/ui/VerseView.tsx`, which already hides `¶` and `§`, and
   keep every space-separated chunk in place so word positions still match. The syntax extraction does not contain these numbers, so
   no retagging is needed. Do not delete them from the source text. Cover plain, superscript, glued and standalone forms (`(17)κυρίῳ`,
   `(10) Εἶπεν`, `¹¹καὶ`, `(⁵)κατὰ`, `⁽)καὶ`, `οἶκον(64)πρὸς`), keep the real verse label, and check headings, search and copied text.
   Also hide leftover Roman chapter numerals (17, in `011`, `013`, `014`, `027`). Add tests, check Sirach 1 and Judith 5 in a browser, ship alone.
2. **Fix the text once, in one wave (`wave17`).** Combine the 390 suspected commas read as full stops (375 verses, 233 of them in Psalms) with
   the 318 live entries in `pending-patches.json`. Review each against Wong and Jasinski; drop the 5 stale entries. Follow the punctuation steps below.
   In the same wave, before any tagging: run `review.py stray` on `010`-`014`, `027`, `036`-`038` and `041`; restore `011` 8:22 from Wong
   with `verseInsertions` (it was fused into 8:21); clear what `scan.py` still reports (capitals or sigma forms inside words, doubled
   punctuation). `013` 14:1 holds only the numeral `XIV`; Swete has no 14:1-20 there, so do not supply text.
   If the whole wave will not fit the budget, split it by book: smaller books first, Psalms (`027`) as its own wave.
3. **Retag only what changed.** Upper bound for the comma cases is 881 sentences, 7,777 words, about 4 batches (roughly 3% of a
   five-hour window each). Run `wave.py reuse` once, after the text is final. Letter-case and accent fixes keep their tags.
4. **Targeted syntax QC.** `old_tag_audit.py` flags 643 of 38,801 sentences (1.7%), mostly an accusative tagged as subject. Start with
   `001`, `024`, `002`, `034`, `032`. Many flags are valid neuter subjects or wrongly parsed words, so read each one and fix with `settag.py`.
   Also run `tag_lint.py` on the sentences retagged in waves 2-4, which shipped without it, and restore the earlier tags of
   `011` 30:27 (S1250) and `012` 4:2 (S149) from the wave 4 backup.
5. **Ruth 1:3 and missing morphology.** 3,807 Greek words have no morphology entry; 106 of them start with a spacing breathing mark
   (`᾿Αβειμέλεχ`), as in Ruth 1:3. Treat those 106 first. Judge the rest from a sample before doing more.

**Decisions for this plan (user, 2026-12-30 evening).** Work from the smallest impact to the largest: display fix, then the books with the fewest
text changes, Psalms last. Use low-cost but accurate methods: review only the affected verse (plus a neighbour when the sentence crosses into it), and give
workers only the changed sentences, with at most the sentence before and after as read-only context. When Wong and Jasinski cannot settle a reading, check another
online LXX (even one with a different text base), then an English translation, only to choose between readings that fit the damaged Swete text.
Fix the 106 spacing-breathing words first, then decide on the other missing morphology from a sample.

6. **Combined lexicon pass (user, 2026-12-30; after the QC, if the budget allows).** In search, merge duplicate Greek entries (Aaron appears twice); when
   one of the duplicates has a Strong's number, that entry is the primary one and supplies the displayed headword. In the English gloss list, ignore a
   leading article ("a (something)") for dictionary order. Code: `src/search/lexemes.ts`.
   **Done 2026-12-30.** 164 duplicate groups merged; look-alikes with different glosses or different Strong's numbers stay separate. Headwords also no
   longer come from inflected NT glosses ("of Aaron", "he burned"): the LXX or Strong's dictionary gloss is used instead.

**Releases (user, 2026-12-30).** Steps 1-6 together are v1.1. Ship all of them before starting v1.2.

**v1.2: LXX glosses that follow the morphology.** **Status: first version done 2026-12-30.** `src/io/lxxMorphGloss.ts` (rules) and `src/io/englishInflection.ts` (English forms) run
on each verse when it is shown, from the loaded parsing and syntax tags. The glossary files, search and the detail panel keep the dictionary gloss, so no data
or cache version changes. About 248,500 of 598,856 words get a changed gloss. Known limits: "he" for any third person singular without a written subject;
a bare undeclined name gets "of" only after nouns such as "sons" or "house"; about 50 frequent lemmas have an LXX sense in place
of the New Testament one, and rarer odd glosses stay odd. `γῆ` is "land" unless the verse names heaven, sea or abyss. Fix a lemma in
`BASE_OVERRIDES` or its word set, and add a case to `tests/lxx-morph-gloss.test.ts`. Original brief: A large, separate task. The user wants a rough, mechanical rule set keyed on lexeme plus parsing,
for example a dative noun shows "in X". Generate it by code, with no per-word model calls. The user expects the app to be feature complete across
Greek NT, LXX and Hebrew after this. Open points to settle at the start: a noun governed by a preposition must not repeat it (`ἐν` + dative should
not read "in in X"), datives of persons usually read "to X", and an article or adjective in the same phrase should not carry the case word again.

**Budget (user, 2026-12-30): start nothing new at 75% of the five-hour limit, then wind down.** Count running workers: about 3% a batch. Commit each step separately with `verify.sh` green. A push can cancel a Pages deployment
that is still queued, so check `gh run list` and confirm the last push deployed.

## Browser checks (done 2026-12-30, phone size, live site and local build)

Passed: hidden verse numbers (Sirach 1, Judith 5, 1 Esdras 1 and 5, 3 Kingdoms 1, 5, 6 and 14), one Aaron entry that finds NT and LXX verses, `νόμος`
and `νομός` separate, English order and letter rail, corrected text (Ruth 1:3, 3 Kingdoms 1:49, Psalms 2, 22 and 118), v1.2 glosses with no overlap,
word tap with syntax colours in Ruth 1:3, and an update from an older installed version with a saved chapter.

Fixed: punctuation could wrap to the next line without its word (`.word-unit`), LXX search previews ran words together, and a spare bracket showed in
1 Esdras 1:4. Not checked: copied text, and dragging the sheet handle (unchanged code).

## Post-release fixes

### Ruth 1:3 (010) — reported regression, investigate before bulk punctuation edits

- Reproduce in the reader before changing data. At release e251a8f the saved verse agrees with Wong and Jasinski on the comma after Νωεμείν and the final stop after αὐτῆς. Run `python3 -B scripts/generate/swete_wave/wit.py 010/1:3` and `python3 -B scripts/generate/swete_wave/stops.py 010` without --queue. The latter found zero candidates in Ruth. Keep 1:3 as a negative control for comma repair. A comma can separate clauses within one sentence.
- Expected in 010_b0000, S5: 15 words, one sentence, two V-S clauses. Word 2 ἀπέθανεν governs the subject phrase at 3–7. Word 9 κατελείφθη governs the coordinated subject at 10–15. The opening and connecting καί (1, 8) have no role. The καί at 11 belongs to the second subject. Compare local clause membership, not absolute IDs. Since 5e3b8a1 the IDs shifted from 11/12 to 10/11, but fingerprint `308b5456`, roles and boundaries stayed the same.
- Check the third word separately. Both witnesses have a smooth breathing on Ἀβειμέλεχ. The base uses a spacing mark (᾿Αβειμέλεχ), the extracted surface is Αβειμέλεχ, and public/lxx-morph/010.json has index 0 there even in 5e3b8a1. The syntax subject tag is present. This is a longstanding morphology gap, not proof of the reported regression.
- Compare a fresh load with an upgraded offline cache. Tap each verb and the name. Check punctuation display, distinct clause highlights, name detail and `lxxExtraSyntax` for the unannotated word in src/io/lxx.ts. Add a focused reader regression test for the reproduced failure. If only the UI or cache differs, fix that path without retagging. If source or morphology changes, regenerate and verify matching fingerprints and review affected tags. Preserve the Ruth 1:2 Μωὰβ and Κελαιών repairs and the four Ruth / two Jonah pilot chunks.

### Punctuation and targeted syntax QC

1. Verify main and the local cache first. Check wave.py status, swete.waves, pending-patches.json and the existing plans and chunks. A clean clone lacks the ignored cache. Resume an open wave before starting another. No initial tag batches remain.
2. Set T=scripts/generate/swete_wave. Start with python3 -B $T/stops.py 027 without --queue. Previous estimates were about 380 candidates including 244 in Psalms. Recount and inspect each in context with wit.py against Wong and Jasinski. A difference alone does not establish a scan error. Preserve sound Swete punctuation.
3. Isolate confirmed changes from unrelated queued patches. Back up plans and checkpoints. Follow the README text-fix procedure with a fresh wave name (wave17 if free). Do not automatically apply every queued patch. Apply reviewed changes with patch.py, resume and check losses, scan, carry and doubles. Preserve verse boundaries. Run reuse once after text is final. A joined sentence needs fresh tags. Never rerun resume after reuse.
4. Validate returned work with wave.py check, tag_lint.py and tag_compare.py. Inspect word alignment including tokens without morphology. Finish, verify fingerprints, bump CORPUS_CACHE, update ledger (kind fix), run verify.sh to ALL GREEN, then commit named files and push. Keep other QC in separate commits.
5. Follow with old_tag_audit.py and targeted checks of merged verbs, vocatives, predicates, genitives and alignment. Review earlier pending repairs separately. Jeremiah S1508 has a reviewed predicate of measure (one warning in 14 sentences). Keep valid readings. Record unresolved cases and usage in this handover.

## Cost comes first
- Tagging is almost the whole cost, about 270,000 small-model tokens or 3% of a five-hour window a batch. The text must be final before any batch is tagged.
  `wave.py reuse` and `tagprep` refuse to run on damaged text: fix the text, do not override them.
- Never repeat a finished step: no `review.py prep` or `finish` on these books, no second `wave.py reuse`, no retagging of a batch that passes.
- Correct a few wrong sentences yourself with `splitclause.py` or `settag.py`. Do not send a batch back for them.
- Keep tool output short. Do not read whole prompt files, data files or worker logs.

## Orchestration (details in the README)
- You plan, run tools and check. Workers tag, on the cheapest model that passes the checks, with `tag-brief.md` and a short prompt.
- At most 3 workers at once in total, none nested, ONE tag batch each on a small model (quality collapses after the first; see README). Do not poll them.
- A worker's report is a claim, not proof. Run `verify_batch.py D/BATCH` on every returned batch (`tag_compare.py` has nothing to compare for new books), read the flags and the sample, and fix sentences with `splitclause.py`.
- Record the token counts your runtime reports with `ledger.py`. Never invent one; leave it out if there is none.

## Rules
- Decided by the user: keep old tags only when just accents or capitals changed and letters, punctuation and grammar data all match
  (`wave.py reuse` does this). Retag every other changed sentence.
- Wong first, Jasinski second. Another online LXX or an English translation only to break a tie those two cannot settle; name it in the
  commit. Never replace a sound Swete reading. Credit restored verses in `docs/data-sources-and-licenses.md`.
- A word Wong has and we lack is normally one our scan lost, but Wong has misprints too. Verse numbers can differ: check the
  neighbouring verses before deleting or inserting.
- Never weaken a test to make it pass. Preserve the `010` Ruth 1:2 regression and the `010` (4 chunks) and `041` (2 chunks) batch boundaries.

## Budget and handover
Check the usage limit before each launch, if your runtime shows it. At 75%,
start nothing new, record tokens, update `AGENTS.md` and `docs/restart.md`, commit only a finished and green wave, leave any open wave on disk,
and give the user this prompt again with the current state filled in. Keep all notes free of instructions tied to one AI tool.
````

## Open issues

- None blocking. Possible follow-ups: global (whole-testament) search UI,
  Nestle1904 as second GNT source, offline "download testament" button,
  BSB/ASV parallel text (ONLY those two — ADR-0001), verse-of-the-day.

## Next command

For LXX fixes use the post-release instructions above. For follow-ups: branch from this branch, keep the
verification suite green, follow `.claude/skills/project-change-control`.

## Known traps

- FL-001 stale SW: bump `corpus-v1` in src/sw.ts in the SAME commit as any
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

## Deuterocanon handoff

Finished 2026-12-31: every World English Bible book is linked to its Greek words, with lines, indents and stanza gaps. The Greek content words without an English phrase in Sirach and 1 Maccabees were read: the English leaves them out. For the rest see "Next." in `docs/restart.md`.
