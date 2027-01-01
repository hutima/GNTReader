# Configuration catalog

One row per configuration axis. Precedence: built-in < config file < env var
< CLI flag (last wins). New axes are validated at startup and fail fast.

| Name | Type | Default | Allowed | Status | Validated | Owner | Last verified |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `base` (vite) | build const | `./` | `./` only (GitHub Pages subpath) | active | invariant test (no absolute-root URLs in dist) | app | 2026-07-06 |
| `gr:variants` | localStorage (`src/state/store.ts`) | `main` | `off` / `main` / `all` | active | unit test | app | Which variant notes of the Greek NT get a letter. The files are `variants/NN.json?v=1`: raise `v` when they change |
| `CORPUS_CACHE` | SW const (`src/sw.ts` + loaders) | `corpus-v67` | `corpus-vN` | active | static check test | app | Bumped when cached data changes shape or URL scheme; v61: doubtful parsings and syntax tags in the LXX; v66: LXX sentences; v67: LXX participle tags |
| Hebrew normalized cache | `chapterCacheKey` in `src/persistence/db.ts` | `macula-hebrew-wlc-lowfat-v4` | versioned source ID | active | unit test | app | v2: one id per clause; v3: sentences; v4: glosses at the part of the word they translate. The stored XML is unchanged, so `CORPUS_CACHE` stays |
| LXX normalized cache | `LXX_CACHE_SOURCE` in `src/io/lxxBooks.ts` | `first1kgreek-swete-tei-v2` | versioned source ID | active | integration | app | The per-work version is suffixed with `LXX_TOKENIZATION_REVISION` (`lxx-syntax-3`). Vite hashes the XML, morphology and syntax per book. The combined version goes into download URLs and the IndexedDB assetVersion field. Missing or mismatched stamps are fallback-only. See FL-009. |
| `DB_NAME` / `DB_VERSION` | idb consts (`src/persistence/db.ts`) | `gnt-reader` / 2 | bump version with schema change (v2 added token `syntax`) | active | unit test | app | 2026-07-06 |
| Display mode | localStorage `gr:displayMode` | `both` | `original` \| `gloss` \| `both` | active | zod parse w/ fallback | ui | 2026-07-19 |
| Theme | localStorage `gr:theme` | `system` | `system` \| `light` \| `dark` (sets `data-theme` on `<html>`) | active | zod parse w/ fallback | ui | 2026-07-06 |
| Reading size | localStorage `gr:readingScale` | `1` | 0.8–1.8, 0.1 step (CSS var `--reading-scale`, not viewport zoom) | active | clamped on load | ui | 2026-07-06 |
| Syntax highlight | localStorage `gr:syntax` | `on` | `on` \| `off` (tap-to-highlight clause by role; also the sentence's other clauses in yellow, Greek verbs in orange: finite ones filled, others underlined) | active | default-on unless `off` | ui | 2026-07-06 |
| Vocabulary mode | localStorage `gr:vocab` | `on` | `on` \| `off` (hide glosses for known words in Both mode) | active | default-on unless `off` | ui | 2026-07-19 |
| Hold selects text | localStorage `gr:holdToSelect` | `on` | `on` (native selection) \| `off` (legacy mark/gloss) | active | default-on unless `off`, including upgrades | ui | 2026-10-11 |
| Quick marking scope (double-tap / legacy hold) | localStorage `gr:vocabMarkLexeme` | `off` | `on` (whole lexeme) \| `off` (just this parse) | active | default-off unless `on` | ui | 2026-07-06 |
| Known words | localStorage `gr:knownLexemes` / `gr:knownParses` | `[]` | JSON string arrays of lexeme / parse keys | active | parsed w/ fallback to empty; Reset in Settings | ui | 2026-07-06 |
| Double-tap window | `DOUBLE_TAP_MS` in TokenSpan | `280` ms | touch/pen only; mouse and keyboard immediate | active | vocabulary mode required | ui | 2026-10-11 |
| Last position | localStorage `gr:lastRef` | John 1 | any valid ref with an optional OT edition | active | zod parse w/ fallback | ui | 2026-07-06 |
| Tutorial seen | localStorage `gr:tutorialSeen` | `off` (unset) | `on` \| `off` — first-launch step-through tour (TutorialModal), teaches vocab mode in the Both view; persisted the moment the tour first auto-shows (fire-once), not only on dismissal, so an un-dismissed tour never re-fires after an app update; "Replay tour" in Settings reopens without resetting this flag | active | zod parse w/ fallback | ui | 2026-07-20 |
| Search result cap | const `SEARCH_RESULT_CAP` | 300 | int > 0 | active | asserted in tests | search | 2026-07-06 |
| Strong's result cap | const `STRONGS_RESULT_CAP` | 40 | int > 0 | active | asserted in tests | search | 2026-07-06 |
| Prefetch radius | const `PREFETCH_CHAPTERS` | 2 | 0-2 | active | asserted in tests | reader | 2026-07-06 |
| Reader window radius | const `WINDOW_RADIUS` (`src/ui/Reader.tsx`) | 2 | int > 0 (chapters kept each side; far ones dropped) | active | verified-by-reading | reader | 2026-07-06 |
| Pinned upstream revisions | `scripts/generate/revisions.json` | see file | `{sourceKey: {repo, rev, license}}`; `rev` is a full commit SHA, never a branch | active | build-time generators only fetch this pinned SHA (`fetchPinned`); no runtime effect | data | 2026-07-20 |
| Supplemental lexicon revisions | consts in `src/io/lexiconDefinitions.ts` | Dodson `74f70358…`; HebrewLexicon `21c9add13…` | full immutable commit SHA only | active | parser tests + exact service-worker URL allowlist | data | 2026-09-08 |
| Vocabulary-progress index | `public/progress/{gnt,ot}.json` (+ `ot-N.json` shards if OT exceeds the 400 KB gzip budget) | built by `npm run generate:progress` (`scripts/generate/progress.ts`) | committed generated JSON; `ot.json` is either the full `{meta,books}` index or a `{meta,shards}` manifest — see ADR-0003 | active | zod-validated on fetch (`src/ui/progress.ts`); generator determinism tests (`tests/progress-generator.test.ts`) | data | 2026-07-20 |
| `bsb_interlinear.py` | script (`scripts/generate/bsb_interlinear.py`) | run manually when the publisher's table changes | writes `public/bsb-interlinear/*.json` (committed, 13 MB raw; one book is loaded at a time). Raise `?v=` in `src/io/bsbInterlinear.ts` when the files change | active | `tests/bsb-interlinear.test.tsx` | data | 2026-12-30 |
| `generate:wordstudy` | npm script (`scripts/generate/wordstudy.ts`) | run manually before a release/PR that changes it | writes `public/wordstudy/gnt.json` (committed, ~220 KB gzip) | active | `tests/wordstudy-generator.test.ts` (unit logic); zod schema at load time (`src/io/wordstudy.ts`) | data | 2026-07-20 |
| Visible-chapter `gr:lastRef` debounce | const `LAST_REF_DEBOUNCE_MS` (`src/state/store.ts`) | 500 (ms) | int > 0; flushed immediately on `pagehide` | active | fake-timer unit test | reader | 2026-07-20 |

No runtime env vars and no secrets exist in this app (static PWA; all data
sources are public). `.env` is unused; if one is ever added, commit a
`.env.example` with its shape and gitignore the real file.

**Vocabulary percentage definition** (Settings → "Vocabulary progress",
`src/ui/progress.ts`): token coverage over every markable token in a book —
each occurrence of a word counts separately (a common word repeated 50 times
contributes 50 to the denominator, not 1). A token counts as known if its
lexeme is marked known OR its exact parse is marked known (same "known"
semantics as reading-mode gloss-hiding, `src/ui/vocab.ts` `isKnown`); a token
known both ways is still counted once, by construction — the generated index
stores one row per unique (lexeme, parse) pair with its token count, so a
row can only ever be added to the "known" side once. 0-token books/testaments
show "—", never `NaN`; 100% is only shown when every token is known.
