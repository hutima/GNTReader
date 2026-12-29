# GNT Reader — Agent Instructions

A reading-focused PWA for the Greek NT, Hebrew OT, and Septuagint (LXX) (Vite + React + TypeScript). Data is MACULA Lowfat XML plus Swete LXX syntax JSON.

## Start here

- Read `docs/restart.md` first for cold-session continuation and current repo state.
- Read `docs/adr/0001-day-one-decisions.md` (and its amendments) for architecture decisions; see also `docs/config.md` and `docs/data-sources-and-licenses.md`.
- For LXX syntax tagging resumption across any agent runtime, use the **"Cold-session restart prompt (agent-agnostic)"** subsection in `docs/restart.md` (paired with `scripts/generate/lxx-syntax-progress.json` and `scripts/generate/lxx-syntax-workflow.py`).

## Verify before claiming done

```bash
npm run typecheck && npm run lint && npm run build && NODE_OPTIONS=--no-experimental-webstorage npm test
```

(Node 26 requires `--no-experimental-webstorage` for Vitest + happy-dom `localStorage`; Node 22 via `.nvmrc` does not.)

For interactive UI gestures (bottom-sheet grabber / swipe-to-dismiss, scroll, focus, pointer/touch drags), also verify in a real Chromium browser — see `CLAUDE.md` for the recipe and sheet-drag standing rules.

## Commit hygiene

- Stage only intended files; never commit `tsconfig.*.tsbuildinfo` or `.generate-cache/`.
- Push to `origin/main` only when requested.
