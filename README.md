# GNT Reader

A reading-focused Progressive Web App for the Greek New Testament (SBLGNT,
MACULA Lowfat) and Hebrew Old Testament (WLC, MACULA Lowfat): tap any word
for lemma, transliteration, gloss, parsing, and Strong's number; search by
morphology or Strong's; track vocabulary-learning progress per book; read
offline. The Greek Old Testament includes provisional clause highlighting for all 57 LXX works. See [release status and correction workflow](docs/restart.md#active-lxx-assignments). Open Greek OT (LXX) in the book picker or
switch editions from the OT reader. Tap annotated LXX words for the lemma and
parsing. Verified matches show **Also in the Greek NT** with verse links and
access to NT word study. Gloss mode uses token-level source data.

## Quickstart

```sh
npm ci
npm test
npm run dev      # http://localhost:5173
```

## Run

| Verb | Command | Output |
| --- | --- | --- |
| dev server | `npm run dev` | http://localhost:5173 |
| tests | `npm test` | Vitest run |
| typecheck | `npm run typecheck` | tsc project build check |
| lint | `npm run lint` | eslint over .ts/.tsx |
| build | `npm run build` | `dist/` (gitignored) |
| preview build | `npm run preview` | serves `dist/` |
| regenerate icons | `npm run icons` | `public/icons/*.png` (committed) |

## Verification

- `npm test && npm run typecheck && npm run lint && npm run build` must all
  exit 0 before any merge (see `.claude/skills/project-change-control`).
- Fresh-clone gate: `d=$(mktemp -d) && git clone . "$d/fresh" && cd "$d/fresh"
  && npm ci && npm test && npm run build`.

### Offline smoke checklist (before any deploy claim)

1. `npm run build && npm run preview`
2. Load the app once (primes the precache), open a chapter.
3. DevTools → Application → Service Workers → status **activated**.
4. DevTools → Network → Offline, then reload.
5. App shell renders; the previously opened chapter still displays.
6. After a redeploy with changes: an unobtrusive "Refresh now" appears; the
   app updates only after tapping it (never mid-use).

### Real-browser smoke

`docs/verification/browser-smoke.mjs` drives the built app in headless
Chromium: fixture load, token detail, gloss mode, continuous-scroll
append/prepend (with drift measurement), morphology + Strong's search
click-through, Hebrew RTL, and offline reload. Setup instructions are at the
top of the script.

## Deploying (GitHub Pages)

`.github/workflows/deploy.yml` builds the app and publishes `dist/` on every
push to `main`. **One-time setup:** in the repo, go to Settings → Pages →
Build and deployment → Source and select **GitHub Actions**. Pages' default
"Deploy from a branch" mode serves the raw source tree — whose entry point
is `./src/main.tsx`, which browsers cannot execute — and renders a blank
page (FL-005); the workflow-based source is required.

The build is fully static and subpath-safe (`base: './'`): assets are
relative and the service worker registers as `./sw.js`, so it works from
`https://<user>.github.io/<repo>/`. Before claiming a deploy works, run the
offline smoke checklist above against the deployed URL, and remember FL-001:
any change to cached data shapes/URLs must bump `CORPUS_CACHE` in
`src/sw.ts` in the same commit.

### Refreshing LXX data

After a successful Pages deployment, use **Check for updates**, accept **Refresh now**
when offered, and reopen the book online. The reader refreshes changed books on demand.
An older copy may appear offline. Use **Clear cache & reload** only as a last resort
while online. It removes downloaded chapters and cached files, so reopen the books
you need before going offline. A queued deployment cannot be fixed by clearing caches.

## Data sources

All corpus data is CC BY 4.0 / public-domain material fetched on demand from
[Clear-Bible MACULA](https://github.com/Clear-Bible) (Greek: SBLGNT Lowfat,
per book; Hebrew: WLC Lowfat, per chapter), plus a bundled compact Strong's
lexicon (public domain via Open Scriptures, CC BY-SA edition). Tiny fixtures
(John 1, Genesis 1) are bundled for first-run/offline use. Details and
attribution: `docs/data-sources-and-licenses.md`. Greek OT dictionary glosses are drawn from [STEPBible.org / Tyndale House Cambridge](https://stepbible.github.io/STEPBible-Data/) (CC BY 4.0), transformed into per-book lemma/POS subsets; they are not a translation. No copyrighted English
translation is included (see ADR-0001 and its amendments for what may be added).

## Docs of record

- `docs/adr/` — architecture decisions (start at ADR-0001)
- `docs/restart.md` — cold-session continuation (state, traps, next steps)
- `docs/failure-log.md` — settled battles (FL-NNN)
- `docs/config.md` — every configuration axis
- `docs/data-sources-and-licenses.md` — provenance and licensing
- `.claude/skills/` — project discipline skill library
