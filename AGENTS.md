# GNT Reader — Agent Instructions

A reading-focused PWA for the Greek NT, Hebrew OT, and Septuagint (LXX) (Vite + React + TypeScript). Data is MACULA Lowfat XML plus Swete LXX syntax JSON.

## Start here

- Read `docs/restart.md` first for cold-session continuation and current repo state.
- Read `docs/adr/0001-day-one-decisions.md` (and its amendments) for architecture decisions; see also `docs/config.md` and `docs/data-sources-and-licenses.md`.
- For the LXX (Swete) correction and syntax project, see the section below.

## LXX correction and syntax project (in progress)

These instructions apply to every agent runtime. The user switches between Claude, ChatGPT and Gemini, so leave all state on disk and keep this file and `docs/restart.md` current.

**User priority (2026-12-30)** — Ship usable syntax for all 57 books first. Wave 8 completed the remaining base texts, morphology and glosses. Continue with the uncompiled books in the ledger. Defer the catch-up wave on shipped books, including the roughly 380 misread full stops, until a later version. Ask before spending tokens on those stops. Keep checking new books before tagging. At about 80% of the five-hour usage limit, launch nothing new and update the handover.

**Wave 14 checkpoint (2026-12-30, evening)** — 55/57 compiled; 048 Isaiah and 056 Daniel (Old Greek) shipped and corrected. 049 Jeremiah: batches b0000-b0008 are tagged and verified on disk, b0009-b0014 remain. Then 053 Ezekiel (15 batches). Keep the shipped-book catch-up deferred. Use the cold-session prompt in docs/restart.md for handover.

- **Resume:** run `python3 -B scripts/generate/swete_wave/wave.py status`, then follow `scripts/generate/swete_wave/README.md`.
- **Details and history:** `docs/restart.md`, LXX section. Machine-readable progress: `scripts/generate/lxx-syntax-progress.json`.
- **Limits:** one orchestrating agent, at most 3 workers in total, no nested workers.
- **Cost:** the user has asked for no unnecessary rework. Tagging is nearly the whole cost (measured in waves 13-14: about 270,000 small-model tokens, or 3% of a five-hour window, a batch), so finish and check the text first,
  use the cheapest worker model that passes the checks, never repeat a finished step, and correct single sentences instead of redoing batches.
- **Push:** the user has asked for each verified LXX wave to be committed and pushed to `origin/main`.
- **Status below is generated** by `scripts/generate/swete_wave/ledger.py`. Do not edit it by hand.

<!-- swete-ledger:start -->
Updated 2026-12-30T19:53Z. 55/57 LXX books compiled (543,405 words).

1. Compiled books still needing text fixes: none
2. Base text, morphology and gloss fixes pending: none
3. Syntax tagging pending: `049`, `053`
<!-- swete-ledger:end -->

**Tag reuse (user decision, 2026-12-30):** keep a sentence's old syntax tags when only accents or capitals changed and its letters, punctuation and grammar data all match (`wave.py reuse`); retag every other changed sentence.


## Verify before claiming done

```bash
npm run typecheck && npm run lint && npm run build && NODE_OPTIONS=--no-experimental-webstorage npm test
```

(Node 26 requires `--no-experimental-webstorage` for Vitest + happy-dom `localStorage`; Node 22 via `.nvmrc` does not.)

For interactive UI gestures (bottom-sheet grabber / swipe-to-dismiss, scroll, focus, pointer/touch drags), also verify in a real Chromium browser — see `CLAUDE.md` for the recipe and sheet-drag standing rules.

## Commit hygiene

- Stage only intended files; never commit `tsconfig.*.tsbuildinfo` or `.generate-cache/`.
- Push to `origin/main` only when requested (LXX waves: standing request, see above).
