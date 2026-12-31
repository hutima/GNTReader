# GNT Reader — Agent Instructions

A reading-focused PWA for the Greek NT, Hebrew OT, and Septuagint (LXX) (Vite + React + TypeScript). Data is MACULA Lowfat XML plus Swete LXX syntax JSON.

## Start here

- Read `docs/restart.md` first for cold-session continuation and current repo state.
- Read `docs/adr/0001-day-one-decisions.md` (and its amendments) for architecture decisions; see also `docs/config.md` and `docs/data-sources-and-licenses.md`.
- For the LXX (Swete) correction and syntax project, see the section below.

## LXX correction and syntax project (v1.1 complete, v1.2 first version)

These instructions apply to every agent runtime. The user switches between Claude, ChatGPT and Gemini, so leave all state on disk and keep this file and `docs/restart.md` current.

LXX syntax release and its QC are complete on main (v1.1, 2026-12-30, cf10854): all 57 works, 601,565 words. Tags are automated and provisional. Do not repeat the initial tagging or any step of the "QC plan" in `docs/restart.md`; results and leftovers are under "v1.1 QC results" there.

v1.2, LXX glosses that follow the morphology, has a first version (see "v1.2" in `docs/restart.md`). The browser checks for v1.1 and v1.2 are done (2026-12-30). v1.2.1 is live (2026-12-30): a transliteration in the word panel, a full-screen book selector, and LXX corrections saved in `public/lxx/*.xml` (edit the text there with `scripts/generate/lxx_text.py`; nothing corrects it at runtime). Since then (all live): grammar data for 2,060 more words, 2,669 low-confidence parses rechecked, syntax tags corrected in the worst flagged books, a BSB reverse interlinear in the English edition's Gloss mode, and a fixed alphabet rail in the Strong's lookup, tapping a BSB phrase to open its Greek or Hebrew word, lexeme lists installed with the app, a second and third round of tag corrections, Swete's verse numbers in all LXX books, and an LXX + NT dictionary with one glossed row per word that opens in its own window (two Strong's numbers always stay two rows). Next is refining tags, morphology and glosses, up to 75% of the five-hour limit with at most 3 agents (progress is in "After v1.2.1" in `docs/restart.md`). Otherwise start no new work at 75% of the five-hour allowance.

- **Resume:** run `python3 -B scripts/generate/swete_wave/wave.py status`, then follow `scripts/generate/swete_wave/README.md`.
- **Details and history:** `docs/restart.md`, LXX section. Machine-readable progress: `scripts/generate/lxx-syntax-progress.json`.
- **Limits:** one orchestrating agent, at most 3 workers in total, no nested workers.
- **Cost:** the user has asked for no unnecessary rework. Tagging is nearly the whole cost (measured in waves 13-14: about 270,000 small-model tokens, or 3% of a five-hour window, a batch), so finish and check the text first,
  use the cheapest worker model that passes the checks, never repeat a finished step, and correct single sentences instead of redoing batches.
- **Push:** the user has asked for each verified LXX wave to be committed and pushed to `origin/main`.
- **Status below is generated** by `scripts/generate/swete_wave/ledger.py`. Do not edit it by hand.

<!-- swete-ledger:start -->
Updated 2026-12-31T00:50Z. 57/57 LXX books compiled (601,565 words).

1. Compiled books still needing text fixes: none
2. Base text, morphology and gloss fixes pending: none
3. Syntax tagging pending: none
<!-- swete-ledger:end -->

**Tag reuse (user decision, 2026-12-30):** keep a sentence's old syntax tags when only accents or capitals changed and its letters, punctuation and grammar data all match (`wave.py reuse`); retag every other changed sentence.


For LXX releases, follow the cache upgrade and Pages checks in docs/restart.md (FL-009). Report push and deployment status separately.

## Verify before claiming done

```bash
npm run typecheck && npm run lint && npm run build && NODE_OPTIONS=--no-experimental-webstorage npm test
```

(Node 26 requires `--no-experimental-webstorage` for Vitest + happy-dom `localStorage`; Node 22 via `.nvmrc` does not.)

For interactive UI gestures (bottom-sheet grabber / swipe-to-dismiss, scroll, focus, pointer/touch drags), also verify in a real Chromium browser — see `CLAUDE.md` for the recipe and sheet-drag standing rules.

## Commit hygiene

- Stage only intended files; never commit `tsconfig.*.tsbuildinfo` or `.generate-cache/`.
- Push to `origin/main` only when requested (LXX waves: standing request, see above).

For the current deuterocanon handoff, see [restart](docs/restart.md#deuterocanon-handoff) and [English plan](docs/plans/english-deuterocanon.md). Review incomplete alignment drafts before continuing.
