# Failure log

Format: `## FL-NNN — <verbatim symptom> (YYYY-MM-DD)` · Status · Symptom ·
Root cause · Evidence · Fix/decision · Links. IDs are sequential, never
reused; supersede rather than edit destructively. Every investigation over
~30 minutes gets an entry; every bug fix's regression test cites its FL-NNN.

## FL-001 — Users see stale app after deploy; new features "missing" (2026-07-06)

- Status: settled (class-level seed; adopted from pwa-reference + the
  reference app's production history)
- Symptom: after a deploy, returning users still run the old version;
  sometimes an update mid-use freezes an installed iOS PWA (page renders,
  taps dead, needs force-quit).
- Root cause: service-worker lifecycle. A new SW sits `waiting` until every
  old tab closes; `skipWaiting()` on install fires `controllerchange` while
  the page is mid-launch (iOS freeze); an unchanged cache name serves stale
  precache forever.
- Fix/decision (ADR-0001): hand-written SW; install waits; activation only
  via user-tap SKIP_WAITING or cold start; page reloads only behind the
  `refreshAccepted` gate; bump the runtime cache version in the same commit
  as any change to the shape/URLs of cached data; offline smoke checklist in
  README before any deploy claim.
- Links: ADR-0001 "PWA / service-worker policy"; `.claude/skills/pwa-reference`.

## FL-002 — App 404s/blank under GitHub Pages subpath (2026-07-06)

- Status: settled (class-level seed)
- Symptom: works at localhost root, breaks at `https://user.github.io/repo/`
  (assets 404, SW registration fails).
- Root cause: absolute-root paths (`/assets/…`, `/sw.js`, `/manifest…`) in
  build output, manifest, or SW registration.
- Fix/decision: `base: './'` in vite config; register SW with
  `import.meta.env.BASE_URL`; relative `start_url`/`scope`/icon paths in the
  manifest; invariant test greps build output for absolute-root URLs.
- Links: ADR-0001 invariant 2.

## FL-003 — XML parsing behaves differently in tests than in the browser (2026-07-06)

- Status: settled (class-level seed, from reference-repo experience)
- Symptom: adapter works in browser, tests see empty tags/upper-case names.
- Root cause: happy-dom upper-cases XML tag names and differs on namespace
  handling (`xml:id` needs `getAttribute('xml:id')` OR `getAttributeNS`).
- Fix/decision: compare `el.tagName.toLowerCase()`; read `xml:id` via both
  paths; fixture-conversion tests run under the same DOM the app ships with.
- Links: `docs/restart.md` known traps.

## FL-004 — Continuous scroll jumps ~a chapter's height when prepending (2026-07-06)

- Status: fixed (regression guard: browser smoke step 5, drift < 6px)
- Symptom: scrolling up to load the previous chapter threw the view far
  downward (tracked verse drifted by exactly the prepended chapter's
  height); in a second variant the previous chapter never loaded at all
  after navigating to a chapter.
- Root cause: two independent issues. (1) Chrome's native scroll anchoring
  (`overflow-anchor: auto`, default) already compensates scrollTop when
  content is inserted above the viewport, and the Reader's own layout-effect
  compensation added the same delta again — double compensation. Safari/iOS
  has no scroll anchoring, so the manual compensation must stay. (2) An
  IntersectionObserver never re-reports a sentinel that REMAINS
  intersecting, so after replacing the rendered range (navigation) the
  already-visible top sentinel fired nothing.
- Evidence: Playwright timeline — set scrollTop=200, prepend height 1444 →
  scrollTop 3089 (= 200 + 2×1444) before the fix; 1644 (= 200 + 1444) after;
  full smoke drift 0.3px.
- Fix/decision: `.reader { overflow-anchor: none }` + keep manual
  compensation (deterministic across engines); recreate the observer keyed
  on the rendered range endpoints so a fresh observer reports initial
  intersections.
- Links: src/ui/Reader.tsx, src/styles.css, scratchpad browser-smoke.

## FL-005 — GitHub Pages serves a blank page (2026-07-06)

- Status: fixed (regression guard: build workflow publishes dist/; blank
  page returns only if Pages source is reverted to a branch).
- Symptom: the site at https://hutima.github.io/GNTReader/ rendered blank.
- Root cause: GitHub Pages was in the default "Deploy from a branch" mode
  (workflow `dynamic/pages/pages-build-deployment`), which publishes the raw
  repository files. The repo-root index.html's entry point is
  `./src/main.tsx` (TypeScript/JSX the browser cannot execute) and `dist/`
  is gitignored, so no built app was ever published — the browser loaded
  index.html, failed to run main.tsx, and showed nothing. Pages was never
  running `npm run build`.
- Evidence: `actions_list` showed one workflow, `dynamic/pages/
  pages-build-deployment` (branch mode); repo had no `.github/workflows/`;
  committed `index.html:16` references `./src/main.tsx`; `.gitignore` lists
  `dist/`.
- Fix/decision: add `.github/workflows/deploy.yml` — checkout, `npm ci`,
  `npm run build`, `upload-pages-artifact ./dist`, `deploy-pages`. Requires
  a one-time repo setting: Settings → Pages → Source = "GitHub Actions".
  Build output verified subpath-safe: relative assets, `register("./sw.js")`
  resolves to `/GNTReader/sw.js`, manifest start_url/scope/icons relative.
- Links: .github/workflows/deploy.yml, vite.config.ts (base './'), FL-002.

## FL-006 — `generate:progress` OOMs partway through the GNT corpus (2026-07-20)

- Status: fixed (regression guard: the generator now completes the full
  27-book GNT + 39-book/929-chapter OT corpus without crashing; see PR 3
  `feat/vocabulary-progress` run logs).
- Symptom: `npm run generate:progress` crashed with `FATAL ERROR: Reached
  heap limit Allocation failed - JavaScript heap out of memory` after ~18 of
  27 GNT books, heap already at ~8 GB (V8's default limit on this machine).
- Root cause: `scripts/generate/harness.ts`'s `installDomShim()` creates ONE
  happy-dom `Window` for the whole generator run, and every book/chapter is
  parsed with a fresh `new DOMParser().parseFromString()` against that same
  shared window. happy-dom retains internal per-`Document` bookkeeping for
  the life of the owning `Window` and never releases it, so heap usage grew
  monotonically with cumulative tokens parsed (~70 KB retained per token)
  regardless of book size, and was NOT reclaimed by an explicit `global.gc()`
  — the references were genuinely still reachable via the shared window, not
  merely uncollected garbage.
- Evidence: isolated repro parsing only the (already-cached) GNT XML files in
  a loop — heap grew Matthew 1.29 GB → Mark 2.07 GB → Luke 3.42 GB → ... →
  Galatians 7.16 GB, unbounded, with `sleep(50)` + forced `gc()` between
  books making no difference (ruling out event-loop starvation). Switching to
  a FRESH `Window` per book, closed via `win.happyDOM.close()` immediately
  after parsing, kept heap usage bounded per-book instead (RSS plateaued
  ~5.1 GB across all 19 cached books; heap dropped back down after each
  `close()`, no monotonic growth).
- Fix/decision: added `installFreshDomShim()` (returns the `Window`) and
  `closeDomShim(win)` to the harness; `scripts/generate/progress.ts` now
  opens+closes a window per GNT book and per OT chapter file (not once for
  the whole run). `installDomShim()` (single shared shim, no close) is kept
  as-is for one-shot generators (`smoke.ts`) and tests, where the corpus is
  small enough that the leak never surfaces. `npm run generate:progress` now
  launches with `node --expose-gc --import tsx ...` so the harness's
  `maybeGc()` can force a collection after each close (belt-and-suspenders;
  the window close is what actually severs the references).
- Links: scripts/generate/harness.ts (`installFreshDomShim`, `closeDomShim`,
  `maybeGc`), scripts/generate/progress.ts (`buildGntBooks`, `buildOtBooks`).
  `scripts/generate/wordstudy.ts` hit the same OOM independently (PR
  `feat/lexeme-word-study`, also a 27-book GNT walk) and was switched to the
  same `installFreshDomShim`/`closeDomShim` per-book pattern rather than
  inventing a second fix.

## FL-007 — happy-dom XML parser corrupts sibling order on self-closing tags (2026-07-20)

- Status: fixed (regression guard: tests/wordstudy-generator.test.ts derivation
  tests against inline self-closing-tag XML)
- Symptom: parsing `strongsgreek.xml` (morphgnt/strongs-dictionary-xml) with
  happy-dom's `DOMParser` produced entries whose children were nested inside
  the wrong sibling, corrupting derivation text and Strong's-ref order.
- Root cause: happy-dom's XML `DOMParser` does not treat `<tag ... />` as
  self-closing for element names it doesn't already recognize as void — it
  opens a new element and nests everything that follows inside it. MACULA
  Lowfat XML (already parsed elsewhere in this app) never uses self-closing
  tags, so the bug was latent until this generator parsed a dictionary XML
  file (`<greek/>`, `<pronunciation/>`, `<strongsref/>`) that does.
  (Same DOM as FL-003, a different quirk of it.)
- Fix/decision: `fixSelfClosingXml()` in `scripts/generate/wordstudy.ts`
  rewrites `<tag .../>` to `<tag ...></tag>` via regex before parsing —
  scoped to this one file rather than patched globally, since no attribute
  value in this dictionary contains the literal substring `/>`.
- Links: scripts/generate/wordstudy.ts (`fixSelfClosingXml`,
  `buildDerivations`), FL-003.


## FL-008 — iPad panel-reflow jump; header/picker didn't follow scroll (2026-07-20)

- Status: fixed (regression guard: browser smoke steps 10a-10d, drift < 6px
  at 768×1024/834×1112, 5-cycle net drift, rotation, and visible-chapter
  tracking).
- Symptom: on 768-834px-wide viewports (iPad mini/Air/Pro portrait), tapping
  a word to open the desktop side panel flex-shrank the reader column
  (768→448px), rewrapping every line and jumping the read position by
  thousands of px (scrollTop +2785px observed at 768×1024). The header
  title, book/chapter picker, and persisted `gr:lastRef` also only ever
  reflected the last *navigated* chapter, never the chapter the reader had
  actually scrolled to during a long continuous-scroll session.
- Root cause: two independent, previously-conflated concerns. (1) No
  compensation existed for a WIDTH-triggered reflow — only FL-004's
  height/prepend anchor existed, which doesn't fire on a pure width change.
  A `.verse`'s own `getBoundingClientRect()` also under-reports its visual
  extent in "Both" mode (a token can overflow its ancestor's reported
  fragment box), so a naive re-anchor on the verse's own rect was wrong;
  the real extent had to be reconstructed from its tokens' rects. (2)
  `store.chapter` conflated "last navigated" (must gate the Reader's
  chapter-window load effect) and "currently visible" (drives header/
  picker/persisted position) — writing the visible chapter into the same
  field as navigation would reset the loaded chapter window on every
  scroll tick.
- Evidence (real Chromium, `docs/verification/browser-smoke.mjs` steps
  10a-10d, 2026-07-20): 768×1024, 5 open/close cycles — max per-cycle
  drift 0.4px, net drift 0.0px after 5 cycles; selecting a 2nd token while
  the panel stays open — 0.4px drift, chapter window unchanged (3 mounted
  chapters, same ids before/after); 834×1112 one cycle — 0.0px; rotation
  768×1024→1024×768 with the panel open — 0.3px; visible-chapter tracking —
  header switched "John 1"→"John 2" mid-scroll, `gr:lastRef.chapter`
  followed to 2 (after its 500ms debounce), `#ch-1` stayed mounted (no
  range reset), scrollTop never jumped back toward the top.
- Fix/decision: `src/ui/anchor.ts` (new, pure/DOM-free) — width-gated ratio
  anchor (`captureWidthAnchor`/`widthRestoreDelta`/`widthChanged`) plus
  `pickVisibleChapter` (viewport-midpoint containment, greatest-intersection
  fallback). Reader.tsx: a `ResizeObserver` gated strictly on rounded-width
  change (not just any resize) re-seats the midpoint verse's captured ratio
  point via `scrollTop +=`, instant, entirely separate ref from FL-004's
  `anchorRef` (no shared state, no double-fire); an rAF-throttled scroll
  listener recomputes both the width anchor and the visible chapter
  continuously. Store gains `visibleChapter` + `setVisibleChapter` (writes
  ONLY that field; appears in NO data-loading dependency array), a
  500ms-debounced `gr:lastRef` write (`LAST_REF_DEBOUNCE_MS`, docs/config.md)
  with a `pagehide` flush so closing the tab never loses the last moment of
  reading position. `navigate()`/`restorePosition()` set `visibleChapter`
  synchronously and cancel any pending debounced write. Consumers switched
  to `visibleChapter`: header title (App.tsx), book/chapter picker's
  current-book/-chapter highlight (BookPicker.tsx), `backup.ts` lastRef.
  `chapter` (navigation) is untouched: Reader's load effect, anchorKey/
  rangeKey, SearchPanel scope, targetVerse click-through.
- Root cause (refinement 2026-07-20, Opus — intermittent close/rotation drift):
  the width restore itself was correct, but the anchor's IDENTITY flipped
  across the reflow. Consecutive `.verse` spans share the line where one ends
  and the next begins, so their token-union rects overlap by ~a line; at that
  boundary `document.elementFromPoint(midX, midY)` can hit the NEIGHBOUR verse's
  token. After the RO re-seated the pre-open verse V at the midpoint, the RO's
  own tail `captureAll()` — and the `scroll` event fired by its `scrollTop +=`
  write — re-captured the anchor as the neighbour W (elementFromPoint's pick),
  with NO real movement. The inverse reflow (panel close) then faithfully
  restored W, leaving V (the content the user/smoke tracked) one text line off.
  V and W coincide at the narrow width but separate ~17-35px at the wide width
  because they rewrap differently, so it surfaced only when the midpoint sat on
  a verse boundary (short verses / extreme ratios) — hence intermittent and
  position-dependent (13/40 varied-position cycles at 834×1112; 0/40 when the
  position was fixed). Evidence: instrumented 834px open/close loop (RO/scroll/
  scrollTop-write timeline + per-candidate verseVisualRect vs elementFromPoint
  geometry) in real Chromium; a failing cycle showed pre-open v-2-20@0.19 →
  post-open re-capture v-2-19@0.858 → close restored v-2-19, smoke drift 17px.
- Fix/decision (refinement 2026-07-20, Opus): do NOT re-capture the width anchor
  while the scroller still sits exactly where the app last PROGRAMMATICALLY
  compensated a layout mutation and no user scroll has moved it since. Reader.tsx
  records `compensatedScrollTopRef` after the RO width restore's `scrollTop +=`
  and after the FL-004 prepend/trim write; `captureAll` skips the width-anchor
  re-capture (pure gate `atCompensatedScroll` in anchor.ts, 0.5px tolerance)
  while `scroller.scrollTop` still equals it — the RO tail + the compensation's
  scroll event no longer flip the anchor, so open→close is a verse-stable
  inverse. Visible-chapter tracking is unaffected (still updates every tick). A
  genuine user scroll moves scrollTop off the compensated value and re-enables
  capture, so scrolling with the panel open still re-anchors correctly. This
  also corrected browser-smoke step 10c: it had re-captured its reference AFTER
  the panel opened and read ~20px as "the gap between adjacent verses" — that
  ~20px WAS this flip; the neighbour it grabbed is not the preserved content.
  10c now captures its reference PRE-open (like 10b), asserting the real
  invariant (pre-open midpoint content preserved across open AND rotation) and
  passing at 0.2-0.4px. Invariants preserved: width-gated RO compensation, the
  separate FL-004 prepend anchorRef, `overflow-anchor:none`, `visibleChapter`
  out of the load-effect deps, no timeouts/arbitrary scrollTop hacks, drift <6px.
  Regression guard: repro loop 0/120 across 3×40 varied-position cycles (2 under
  CPU load), full browser smoke 3× green, `tests/reader-anchor.test.ts`
  +4 `atCompensatedScroll` cases.
- Links: src/ui/anchor.ts, src/ui/Reader.tsx, src/state/store.ts,
  src/ui/BookPicker.tsx, tests/reader-anchor.test.ts,
  tests/visible-chapter.test.tsx, docs/verification/browser-smoke.mjs
  (steps 10a-10d), FL-004 (distinct height/prepend anchor, cross-linked).

## FL-009 — LXX syntax can stay missing after a data release (2026-12-30)

- Status: fixed in 688cf84. Live upgrade smoke pending.
- Cause: IndexedDB could return a chapter parsed before the syntax file existed. The service worker cache name did not invalidate that record. The reset button also left normalized chapters intact.
- Fix: Vite embeds per-file digests. A changed book gets versioned requests and its saved chapter must match the combined stamp. Old records remain available when offline. Partial annotation loads are not persisted as current. Reset clears the chapter store.
- Evidence: tests/lxx-cache.test.ts covers old, unversioned and current records with simulated offline requests. tests/lxx.test.ts checks the three versioned fetches. See the live upgrade steps in restart.md.
