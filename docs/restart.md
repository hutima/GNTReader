# restart.md — cold-session continuation

Last updated: 2026-12-30 (LXX syntax 25/57 books compiled / 60.3% corpus; next 027_b0008, 027_b0009)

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
- **Completed & compiled books (`public/lxx-syntax/*.json` — 25 of 57 works, 360,800 words, 193 batches, 89.3% roled):**
  - `001` Genesis (32,211 words, 17 batches, 265,033 bytes, 88.5% roled, 965 OCR flags, 965 reviewed)
  - `002` Exodus (24,390 words, 12 batches, 199,677 bytes, 89.7% roled, 663 OCR flags, 663 reviewed)
  - `003` Leviticus (18,906 words, 10 batches, 151,356 bytes, 90.2% roled, 308 OCR flags, 308 reviewed)
  - `004` Numbers (24,721 words, 13 batches, 202,694 bytes, 91.3% roled, 186 OCR flags)
  - `005` Deuteronomy (22,303 words, 11 batches, 180,452 bytes, 91.0% roled, 0 OCR flags)
  - `006` Joshua (14,601 words, 7 batches, 116,364 bytes, 91.1% roled, 0 OCR flags)
  - `008` Judges (Alexandrinus) (15,547 words, 9 batches, 121,559 bytes, 87.2% roled, 0 OCR flags)
  - `010` Ruth (2,027 words, 4 batches, 15,161 bytes, 86.3% roled, 0 OCR flags)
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
  - Restart Wave 4 (`012` 2 Kingdoms — 10 batches / 17,659 words, `concurrency: 2`): **`989,315` total tokens** (`529,906` in / `459,409` out; **`56.02` tokens/word**, 1 targeted retry, 0 fallbacks).
  - Restart Wave 5 (`013` 3 Kingdoms — 11 batches / 20,241 words, `concurrency: 2`, OCR flags on): **`1,323,610` total tokens** across two sessions (`413,631` for `b0000`–`b0003` on 2026-12-28 + `909,979` [`492,241` in / `417,738` out] for `b0004`–`b0010` on 2026-12-29; **`65.39` tokens/word**, 6 targeted retries, 0 fallbacks, **`1,025` OCR flags**).
  - Restart Wave 6 (`014` 4 Kingdoms — 9 batches / 18,303 words, `concurrency: 2`, OCR flags on): **`1,143,677` total tokens** (`570,256` in / `573,421` out; **`62.49` tokens/word**, 3 targeted retries, 0 fallbacks, **`733` OCR flags**).
- **Enforced limit (~30% of earlier Wave 1):**
  - Set tagging concurrency to 1 and OCR review concurrency to 2. The earlier concurrency=8 attempt ended with zero checkpoints.
  - Do **not** exceed ~16 batches (~30k–36k words / ~2.1M tokens) per workflow run so individual quota limits are respected.

### Active LXX assignments

Updated 2026-12-30T00:27:37+00:00 by codex-25946-a41518. Check local claims in `.generate-cache/lxx-syntax/claims/` before dispatch. The table is a snapshot. Coordinate shared writes with the active supervisor.

| Orchestrator | Worker | Task | Batch | Started (UTC) | Status |
| --- | --- | --- | --- | --- | --- |
| — | — | — | — | — | No active assignments |

**Workflow** From 024 onward, screen the extracted Greek, triage and review flags, validate correction candidates, regenerate affected morphology and glosses, and re-extract before syntax tagging. One worker handles older OCR. Never overwrite cached syntax or reassign a live claim.

### Last session (2026-12-29, Codex)
- `gpt-6-luna` via Codex CLI. Slice spends 177,630 + 220,011 + 171,112 + 195,650 + 177,576 + 188,191 + 189,517 + 191,553 + 124,872 + 83,600 + 108,991 + 116,151 + 114,157 + 145,244 + 137,882 + 147,968 + 105,882 + 151,782 + 142,906 + 133,201 + 152,157 + 152,278 + 131,384 + 206,645 + 185,868 + 113,426 + 128,882 + 223,007 + 161,875 + 194,819 + 207,200 + 177,251 + 162,033 + 166,822 + 126,844 + 213,080 + 241,601 + 175,486 + 172,927 + 141,353 + 116,385 + 236,506 + 235,076 + 222,544 + 20,552 + 182,099 + 223,004 + 175,101 + 210,976 + 205,998 + 161,807 + 76,421 + 82,696 + 73,527 + 202,559 + 187,854 + 205,190 + 159,403 + 79,619 + 81,734 + 78,507 + 82,205 + 93,819 + 85,042 + 114,013 + 109,402 + 112,323 + 109,533 + 111,298 + 114,981 + 87,286 + 83,275 + 79,945 + 41,176 + 45,745 + 143,627 + 150,962 + 112,372 + 140,086 + 174,167 + 192,942 + 170,230 + 187,104 = **12,217,905** tokens (no session cap). 125 retries, 60 fallbacks, 4219 new OCR flags.
- OCR used 5,889,449 tokens for 5,419 reviewed flags, plus 157,423 words screened. Review decisions are tracked. Older correction candidates await application and retagging.
- Uncapped session, slice 83 (3 worker results recorded). Partial: 027 8/17. Unstarted: 31. Next: 027_b0008, 027_b0009. Next-session default cap = 9,774,324.
- Completion rate 360,800 / 598,224 words (60.3%), 25/57 books.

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
- **OCR restart** Pre-syntax scans 024 6/6, 025 3/3, 026 4/4, 027 17/17, 028 3/3, 029 4/6. Prepared 024 (91 applied), 025 (25 applied), 026 (259 applied), 027 (308 applied), 028 (64 applied). Older scans 001 17/17, 002 12/12, 003 10/10, 004 5/13. Unscanned older works 005, 006, 008, 010, 011, 012, 041. Check active claims before assigning the next missing batch.
- **Partial** 027 8/17. Resume 027_b0008, 027_b0009. A fresh clone starts partial books at b0000.
- **Pending** 32 books including 31 unstarted, 237,424 words in total. Local cache leaves 125 batches / 220,742 words to tag.
- **OCR backlog** 330 unreviewed flags across 024 (21), 025 (11), 026 (29), 027 (34), 004 (186), 029 (49). Partial books have raw flag counts. Retag queue has 106 sentences for 013 and 187 for 014.
- **Pre-packed restart schedule** 10 waves in `scripts/generate/lxx-syntax-progress.json`.

### Cold-session restart prompt (agent-agnostic)

Copy and paste the block below into any AI agent session to resume cleanly from whatever chunks and commits are on disk:

````markdown
Resume LXX syntax tagging for `hutima/GNTReader` (`/Users/hutima/.gemini/antigravity/scratch/GNTReader`, branch `main`).

Act as orchestrator, be ready for a surprise token budget end, and orchestrate one tagging agent and two OCR agents, including one assigned to backlog.

## 1. Read First (do not re-explore the whole repo)
Read only these four files before taking action:
- `AGENTS.md`
- `docs/restart.md` (section: "LXX Syntax Tagging — Cold-Session Restart Guide")
- `scripts/generate/lxx-syntax-progress.json`
- `scripts/generate/lxx-syntax-workflow.py`

## 2. Session Target Budget & Model Rules (do NOT re-test `flash_lite`)
1. **Dynamic session token cap:**
   - Session cap is dynamic: ask the user. The default for a new session is 80% of the previous session's `tokens_spent` (see `token_budget.session_*` / `current_session` in `scripts/generate/lxx-syntax-progress.json`). Last session spent 12,217,905, so the default is 9,774,324.
   - **Sliced execution:** Run in 2-batch slices (`max_batches: 2`, `max_tokens` = `cap - spent`) and update `scripts/generate/lxx-syntax-progress.json` (`current_session.tokens_spent`, `partial_works`, `status`) + `docs/restart.md` after **every** slice, then commit and push them (`npm run generate:lxx-syntax:ocr-flags -- <work>` too).
   - Follow the active session limit. When token_cap is null, continue until the runtime reports exhaustion or the user stops work.
2. **Gemini Batch API (50% cheaper, no 429s) if available:** Check whether `GEMINI_API_KEY` is configured. Only if it is set (or I choose to provide it), generate JSONL requests using the exact `INSTRUCTIONS`, `SCHEMA`, and `pack_batches` logic from `scripts/generate/lxx-syntax-workflow.py`, submit one tagging batch per async Batch API job (`gemini-2.5-flash`), and write validated outputs to `.generate-cache/lxx-syntax/chunks/<work>/<batchId>.json`.
3. **Workflow / sub-agent runner (default when `GEMINI_API_KEY` is unset):**
   - **Skip re-benchmarking `flash_lite`.** Use the available reliable low-cost worker. The Codex session used gpt-6-luna via codex exec with structured JSON, empty OCR arrays and nullable notes. For the workflow runner use a flash-tier model (`model="flash"`), `batch_words=2200`, `concurrency=1`, `max_batches=1` for tagging and two distinct OCR batches, `max_tokens=<available runtime tokens>`.
   - Assign one tagging worker and two OCR workers per slice. Give each reviewer a distinct batch of up to 100 flags. Complete each slice before starting the next and keep the instructions byte-identical.
   - Never re-tag batches already checkpointed in `.generate-cache/lxx-syntax/chunks/<work>/`.
   - Note: `.generate-cache/` is gitignored and local-only. A fresh clone has no cached chunks, so partial books restart from `b0000`. Only compiled outputs (`public/lxx-syntax/*.json`) and OCR flag files (`scripts/generate/lxx-ocr-flags/*.json`) are in git.

## 3. Execution Steps
1. Verify `.generate-cache/lxx-syntax/extracted/` exists (all 57 files); if missing, regenerate with `npm run generate:lxx-syntax:extract`.
2. **First inspect `.generate-cache/lxx-syntax/chunks/`** for partially done books (next 027_b0008, 027_b0009):
   - Compare `ls .generate-cache/lxx-syntax/chunks/<work>/ | wc -l` against `est_batches` in `scripts/generate/lxx-syntax-progress.json`.
   - Any book whose chunk count matches `est_batches` but lacks `public/lxx-syntax/<work>.json` should be compiled right away before tagging more waves.
   - Resume the first incomplete `restart_wave` (cached batches in `.generate-cache/lxx-syntax/chunks/<work>/` are skipped automatically).
3. Run `scripts/generate/lxx-syntax-workflow.py` for one tagging batch per slice with `Args={"works": [...], "batch_words": 2200, "concurrency": 1, "max_batches": 1, "max_tokens": <available runtime tokens>, "model": "flash"}` via your agent runtime's workflow/sub-agent runner (Antigravity: `run_workflow` with `ScriptPath="/Users/hutima/.gemini/antigravity/scratch/GNTReader/scripts/generate/lxx-syntax-workflow.py"`). Runtimes without that runner must reproduce the same `INSTRUCTIONS`, `SCHEMA`, `pack_batches`, and validation logic and write chunks to `.generate-cache/lxx-syntax/chunks/<work>/<batchId>.json`. Use the OCR review workflow on distinct unreviewed batches, with triage first and the apply script to save verdicts and stage candidates. Run slices sequentially, updating/committing progress + OCR flags and reviewed JSON after each slice, and stop at the active cap or runtime token exhaustion.
4. Compile all newly completed books:
   `npm run generate:lxx-syntax:compile -- <work1> <work2> ...`
   And aggregate optional OCR flags (emitted from wave `013` on; `012` and earlier have none):
   `npm run generate:lxx-syntax:ocr-flags -- <work1> <work2> ...`
5. Update `scripts/generate/lxx-syntax-progress.json` (move completed works into `completed_works`, update `pending_works_count`, remove consumed `restart_waves`, update `current_session`, use the current worker split) and `docs/restart.md` with newly completed books, remaining `restart_waves`, current status, and actual token spend.
6. Verify everything passes:
   `npm run typecheck && npm run lint && npm run build && NODE_OPTIONS=--no-experimental-webstorage npm test`
7. Report books compiled, retry/fallback counts, OCR flags collected, cumulative tokens spent (vs the session cap), and commit & push only the intended files (`public/lxx-syntax/*.json`, `scripts/generate/lxx-ocr-flags/*.json`, `scripts/generate/lxx-ocr-flags.mjs`, `package.json` if changed, `scripts/generate/lxx-syntax-progress.json`, `scripts/generate/lxx-syntax-workflow.py` if changed, `docs/restart.md`, `AGENTS.md` if changed — excluding `tsconfig.*.tsbuildinfo` and `.generate-cache/`) directly to `origin/main`.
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
