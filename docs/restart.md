# restart.md — cold-session continuation

Last updated: 2026-12-28 (LXX syntax plumbing + 10/57 books merged; remaining 47 books queued across 18 budget-capped restart waves)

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
  - `src/io/lxx.ts`, `src/io/sources.ts`, `src/domain/schema.ts` — parallel lazy loading of `public/lxx-syntax/<work>.json` (`LXX_TOKENIZATION_REVISION = 'lxx-syntax-1'`, `lxx-corpus-2` retained for offline upgrades) + `lxxExtraSyntax` so even un-lemmatized Swete words participate in clause highlighting.
  - `src/sw.ts` (`CORPUS_CACHE = 'corpus-v9'`), `vite.config.ts` (`lxx-syntax/**` in `globIgnores`) — runtime-cached on demand, never precached.
  - `src/ui/VerseView.tsx` & `src/ui/DetailPanel.tsx` & `src/ui/syntax.ts` — colored tap-to-highlight clause tinting (`.syn-*`, identical to GNT / Hebrew OT) and `Automated · provisional` provenance label in `DetailPanel`.
- **Completed & compiled books (`public/lxx-syntax/*.json` — 10 of 57 works, 175,483 words, ~89.4% roled, 0 fallbacks):**
  - `001` Genesis (`32,211` words, 17 batches, `258.8 KB`)
  - `002` Exodus (`24,390` words, 12 batches, `195.0 KB`)
  - `003` Leviticus (`18,906` words, 10 batches, `147.8 KB`)
  - `004` Numbers (`24,721` words, 13 batches, `197.9 KB`)
  - `005` Deuteronomy (`22,303` words, 11 batches, `176.2 KB`, `91.0%` roled)
  - `006` Joshua (`14,601` words, 7 batches, `113.6 KB`, `91.1%` roled)
  - `008` Judges (Alexandrinus) (`15,547` words, 9 batches, `118.7 KB`, `87.2%` roled)
  - `010` Ruth (`2,027` words, 4 batches, `14.8 KB`)
  - `011` 1 Kingdoms (`19,697` words, 10 batches, `153.0 KB`, `86.6%` roled)
  - `041` Jonah (`1,080` words, 2 batches, `7.8 KB`)

### Token usage & hard budget limit for future waves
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
- **Enforced limit (~30% of earlier Wave 1):**
  - `scripts/generate/lxx-syntax-workflow.py` defaults to `model="flash"`, `max_tokens=2_100_000` (enforced via `with_budget`), `max_batches=16`, `batch_words=2200`, `concurrency=8`.
  - Do **not** exceed ~16 batches (~30k–36k words / ~2.1M tokens) per workflow run so individual quota limits are respected.

### Remaining work & exact restart steps
- **Partial:** none.
- **Pending (47 books):** `422,782` words across works `012`–`040`, `042`–`059`.
- **Pre-packed restart schedule:** `scripts/generate/lxx-syntax-progress.json` lists all **18 budget-capped restart waves** (each ≤ 16 batches / ≤ 36k words except `027` at 17, starting with `["012"]` 2 Kingdoms).
- **How to resume one wave in a future session:**
  1. Ensure extracted Swete files exist (if `.generate-cache/lxx-syntax/extracted/` was cleared, regenerate deterministically with `npm run generate:lxx-syntax:extract`).
  2. Pick the next wave from `scripts/generate/lxx-syntax-progress.json` (`restart_waves[i].works`) and run `run_workflow` with `ScriptPath=".../scripts/generate/lxx-syntax-workflow.py"` and `Args={"works": [...], "batch_words": 2200, "concurrency": 8, "max_batches": 16, "max_tokens": 2100000, "model": "flash"}`. Existing chunks in `.generate-cache/lxx-syntax/chunks/<work>/` are skipped automatically.
  3. Compile newly completed books: `npm run generate:lxx-syntax:compile -- <work1> <work2> ...`
  4. Update `scripts/generate/lxx-syntax-progress.json` and `docs/restart.md`, then run `npm run typecheck && npm run lint && npm run build && NODE_OPTIONS=--no-experimental-webstorage npm test` (Note: Node 26 requires `--no-experimental-webstorage` for Vitest + happy-dom `localStorage`, or use Node 22 via `.nvmrc`).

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
