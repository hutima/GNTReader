# GNT Reader — Agent Instructions

A reading-focused PWA for the Greek NT, Hebrew OT, and Septuagint (LXX) (Vite + React + TypeScript). Data is MACULA Lowfat XML plus Swete LXX syntax JSON.

## Start here

- Read `docs/restart.md` first for cold-session continuation and current repo state.
- Read `docs/adr/0001-day-one-decisions.md` (and its amendments) for architecture decisions; see also `docs/config.md` and `docs/data-sources-and-licenses.md`.
- For the LXX (Swete) correction and syntax project, see the section below.

## LXX correction and syntax project (in progress)

These instructions apply to every agent runtime. The user switches between Claude, ChatGPT and Gemini, so leave all state on disk and keep this file and `docs/restart.md` current.

Next, follow the five-step "QC plan" in `docs/restart.md`: hide stray numbers such as `(3)`, fix punctuation and queued text patches in one wave, retag only changed sentences, then targeted syntax QC and missing morphology. The user approved correcting confirmed punctuation cases and retagging affected sentences in a separate wave. Do not repeat initial tagging. Start no new work at 75% of the five-hour allowance.

Initial LXX syntax release complete on main (e251a8f, wave 16). All 57 works compiled, 601,542 words. Tags are automated and provisional. See docs/restart.md for the next session.

- **Resume:** run `python3 -B scripts/generate/swete_wave/wave.py status`, then follow `scripts/generate/swete_wave/README.md`.
- **Details and history:** `docs/restart.md`, LXX section. Machine-readable progress: `scripts/generate/lxx-syntax-progress.json`.
- **Limits:** one orchestrating agent, at most 3 workers in total, no nested workers.
- **Cost:** the user has asked for no unnecessary rework. Tagging is nearly the whole cost (measured in waves 13-14: about 270,000 small-model tokens, or 3% of a five-hour window, a batch), so finish and check the text first,
  use the cheapest worker model that passes the checks, never repeat a finished step, and correct single sentences instead of redoing batches.
- **Push:** the user has asked for each verified LXX wave to be committed and pushed to `origin/main`.
- **Status below is generated** by `scripts/generate/swete_wave/ledger.py`. Do not edit it by hand.

<!-- swete-ledger:start -->
Updated 2026-12-30T21:11Z. 57/57 LXX books compiled (601,542 words).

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
