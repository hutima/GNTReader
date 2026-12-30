# restart.md — cold-session continuation

Last updated: 2026-12-30 (LXX syntax 40/57 compiled, 473,227 words; 012/027/013/014 fixed & compiled)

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
  - `src/sw.ts` (`CORPUS_CACHE = 'corpus-v11'`), `vite.config.ts` (`lxx-syntax/**` in `globIgnores`) — runtime-cached on demand, never precached.
  - `src/ui/VerseView.tsx` & `src/ui/DetailPanel.tsx` & `src/ui/syntax.ts` — colored tap-to-highlight clause tinting (`.syn-*`, identical to GNT / Hebrew OT) and `Automated · provisional` provenance label in `DetailPanel`.
- **Completed & compiled books (`public/lxx-syntax/*.json` — historical subset, see progress JSON for all 37 compiled works):**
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
Updated 2026-12-30T13:09Z. Maximum 3 simultaneous workers; nested subagents disabled. Never restart `resume_luna.py` unchanged.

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
| 1. Remaining compiled-book fixes | `015`, `016`, `017`, `018`, `019`, `020`, `021`, `022`, `023`, `024`, `025`, `026`, `028`, `029`, `030`, `031`, `032`, `033`, `034`, `035` | **Pending** | Resolved on disk, awaiting apply: `017`, `018`, `019`, `020`, `021`, `022`, `023`, `024`, `025`, `026`, `028`, `029`, `030`, `031`, `035`, `015`, `016`, `032`, `033`, `034` |
| 2. Remaining base text, morphology, glosses | `042`, `043`, `044`, `046`, `047`, `048`, `049`, `050`, `051`, `052`, `053`, `054`, `055`, `056`, `057`, `058`, `059` | **Pending** | Must ship before step 3 |
| 3. Remaining syntax tagging | `042`, `043`, `044`, `046`, `047`, `048`, `049`, `050`, `051`, `052`, `053`, `054`, `055`, `056`, `057`, `058`, `059` | **Pending** | `batch_words=2200` |

- **Totals:** 40/57 books compiled, **475,470** words.
- **Tokens:** historical recorded Luna tokens **30,406,955**; Antigravity workflow tokens **2,819,982**; worker tokens since 2026-12-30 **8,623,229** (as reported by each runtime, per worker in `swete.worker_tokens`; orchestrator usage is not included).
<!-- swete-ledger:end -->
- **Policy (supersedes older OCR/Bible Hub/PDF rules):** Use pinned Wong (`LXX-Swete-1930`, `.generate-cache/lxx-syntax/wong/`) as primary comparator and Jasinski (`LXX-Swete`, `.generate-cache/lxx-syntax/jasinski/`) where available. Skip routine Bible Hub checks, PDF scans, and separate OCR review gates; delegate linguistic checks and targeted retagging to inexpensive `flash` workers. Preserve `010` Ruth 1:2 regression and `010`/`041` historical pilot chunk boundaries.

### Last session (2026-12-29, Codex)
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
  - Bumped `LXX_TOKENIZATION_REVISION = 'lxx-syntax-2'` (`src/io/lxxBooks.ts`, with `'lxx-syntax-1'` fallback in `src/io/sources.ts`) and `CORPUS_CACHE = 'corpus-v11'` (`src/sw.ts`) so updated syntax loads cleanly on tap.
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

Copy and paste the block below into any AI agent session to resume cleanly from whatever chunks and commits are on disk:

````markdown
Continue the LXX Swete correction and syntax tagging project in the GNTReader repository
(`/Users/hutima/.gemini/antigravity/scratch/GNTReader`, branch `main`, commit and push straight to `origin/main`).
Finish it through the final syntax tagging. Everything below uses ordinary shell commands, so any agent can do it.

## Start
1. Read `AGENTS.md`, "Active LXX assignments" in `docs/restart.md`, and all of `scripts/generate/swete_wave/README.md`.
2. Run `git status -sb`, `git log -n 5 --oneline`, `python3 -B scripts/generate/swete_wave/wave.py status`.
   Files on disk are authoritative. Uncommitted text, morphology or gloss changes belong to the OPEN WAVE shown by `status`:
   finish that wave first and never discard them. Work in flight is in `.generate-cache/` on this Mac only (not in git).
   Never delete it, never restart `resume_luna.py`, and run one lead agent at a time.

## State when this prompt was last updated (2026-12-30; `wave.py status` is authoritative)
- Pushed: waves 2-4 (`010`-`014`, `027`, `036`-`038`, `041`).
- OPEN, uncommitted, on this Mac: `wave5` = `001 002 003 004 005 006 008`. Text applied and checked for losses. Tags are
  answered and checked for all of `001` and `002`, and `003` b0, b1, b4. `wave.py reuse` has been run (`_r0000` batches hold reused tags).
  Still to tag, 23 batches: `003` c0-c1, `004` c0-c5, `005` c0-c5, `006` c0-c4, `008` c0-c3.
  Batch folder: `.generate-cache/lxx-syntax/swete-wave-backup/wave5/work`. No workers were left running.
- Edit reviews are answered for `015`-`026`, `028`-`035`, `043`-`046`, `048`-`059`. `015`-`035` and `043`-`059` were audited once and
  corrected; they still need `review.py finish`. `042` and `047` have a plan
  file but no review batches yet: run `review.py prep`, `gaps` and `stray` on them as the README describes.

## Steps, in this order
A. OPEN WAVE, if any: get missing tag batches answered, run `wave.py check`, `tag_lint.py` AND `tag_compare.py` on each, `wave.py finish`, then "Ship" below.
   Its text has already passed `losses.py`. Later text fixes go through `patch.py`, then `wave.py resume WAVE WORK...`; note that `resume`
   rewrites the `_b` batches, so finish all text fixes first and run `wave.py reuse` once, last, before tagging.
B. Finish edit reviews that `status` lists as missing (`*_vs`, `*_vg`, `*_vNN`). Then for each book:
   `review.py audit` every batch and read each line, correct verdicts with `review.py fix` / `hand`, then `review.py finish`.
C. Compiled books, as waves of about 3-7 books:
   1. `001 002 003 004 005 006 008`
   2. `015`-`026`
   3. `028`-`035`, with Wisdom (`033`) 3:4b-3:17 restored: correct 3:4 and add 3:5-3:17 through `verseInsertions`
   4. Catch-up: `010`-`014`, `027`, `036`-`038`, `041`. Run `review.py stray` on them, repair the damaged chapter openings
      listed under "Known follow-ups" in the README, and apply OCR flags the taggers raised if Wong confirms them.
      Also run `tag_lint.py` on the wave 2-4 retagged sentences and correct real mistakes (waves 2-4 shipped before that check existed).
   Each wave: `wave.py start` -> `losses.py` (fix every real loss before tagging) -> `wave.py reuse` -> workers tag -> `wave.py check` + `tag_lint.py` + `tag_compare.py` -> `wave.py finish` -> Ship.
D. Base text, morphology and glosses for every uncompiled book: `042 043 044 046 047 048 049 050 051 052 053 054 055 056 057 058 059`.
   Same review steps and `wave.py start`; no tagging happens yet. Ship all of them (ledger kind `base`) before step E.
E. Syntax for those same books: `wave.py tagprep WORK...` (2,200-word batches) -> workers tag `.generate-cache/lxx-syntax/tag-work/`
   -> `wave.py taginstall`, then compile and collect OCR flags as the README's "New books" section says -> Ship (ledger kind `syntax`).
F. Done when `status` shows nothing open, the progress table shows 57/57 books compiled, `verify.sh` is green and everything is pushed.

Ship: bump `CORPUS_CACHE` in `src/sw.ts`, run `ledger.py`, run `verify.sh` (must end `ALL GREEN`), commit named files, push.
Never commit `.generate-cache/`, `tsconfig.*.tsbuildinfo`, `__pycache__` or witness text dumps.

## Workers
- Be a thin orchestrator. Use your runtime's inexpensive capable model with the briefs in `scripts/generate/swete_wave/`
  (`review-brief.md`, `tag-brief.md`). At most 3 workers at once in total, no nested workers. Count running workers before each launch.
- About 3 tag batches or 4 review batches per worker. A tagging worker takes about 15-20 minutes. Check its output yourself with `wave.py check`
  (counts tags only) and `tag_lint.py` (finds predicates tagged as subjects), and read what the lint still lists: workers call real mistakes genuine.
- Record tokens with `ledger.py` after each return. Never invent a number; omit it if your runtime gives none.

## Lessons that cost time
- Workers place words badly in free-form edits. Use the aligned `review.py` method, not `resolve.py`.
- Workers reject too many insertions. Wong transcribes the same edition, so a word it has and we lack is normally a word our scan lost.
  Wong also has its own misprints: use `review.py fix BATCH set N TEXT` to accept an edit with the typo corrected.
- Tagging mistakes that pass `wave.py check`: the predicate of "these are the generations of X" tagged `s` instead of `p`, and
  indirect objects tagged `adv`. `tag_compare.py` prints old and new tags side by side; `--restore` puts better old tags back.
- When you correct tags by position, print word[tag] afterwards and read it: off-by-one edits still pass the count check.
- A worker's report is a claim, not proof. One said no script made its tags when it had filled runs by code. Run the checks yourself.
- Workers running together share a scratch folder: file names there must carry the full batch name, or one book's tags land in another's file.
- DECIDED by the user (2026-12-30): keep a sentence's old tags when only accents or capitals changed and its letters, punctuation and grammar
  data are all the same; retag every other changed sentence. `wave.py reuse WAVE WORK...` does exactly this. Do not loosen the test: most
  accent fixes also change the grammar data (`ὀγδόη` subject -> `ὀγδόῃ` dative). It saves about 5-10% of the words, not more.
- Verse numbers differ between the TEI and Wong. A clause may sit in the neighbouring verse: never delete it unless `audit` shows it
  survives nearby, and never insert it twice (`DUP`). `losses.py` is the final guard, ignoring verse numbers.
- Do not run `review.py prep` again on a book under review: it deletes that book's batches.
- After `wave.py start`, run the type check at once. The manifest writer can misplace or repeat settings in entries that have `verseInsertions`.
- Tests with hard-coded snippets of a corrected verse may need updating to the corrected text. Never weaken a test to pass it.
- Psalm and ode titles already exist as headings in the TEI. Parenthesised numbers such as `(13)` are the edition's own numbering. Keep both.
- Preserve the `010` Ruth 1:2 regression and the `010` (4 chunks) and `041` (2 chunks) pilot batch boundaries.

## Sources
Wong first, Jasinski second. Third source: only when those two cannot settle an uncertain reading, check another online LXX text or an
English translation as a tiebreaker between readings that fit the damaged Swete text, and name it in the commit. Never replace a sound
Swete reading with another edition's. Credit restored verses in `docs/data-sources-and-licenses.md`. Skip PDF scans and separate OCR review.

## Budget and handover
Watch your usage limit if your runtime shows it. Near 80%, start only workers that will finish before 90%. At about 90%, start nothing new,
let running workers finish or stop them (answered batches are kept), record tokens, update the docs, commit only a finished and green wave,
and leave any open wave on disk. Keep `AGENTS.md` and `docs/restart.md` current and free of runtime-specific instructions,
because the user switches between Claude, ChatGPT and Gemini. Then give the user this prompt again with the current state filled in.
````

## Open issues

- None blocking. Possible follow-ups: global (whole-testament) search UI,
  Nestle1904 as second GNT source, offline "download testament" button,
  BSB/ASV parallel text (ONLY those two — ADR-0001), verse-of-the-day.

## Next command

None — MVP shipped. For follow-ups: branch from this branch, keep the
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
