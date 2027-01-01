# GNT Reader — working notes for AI sessions

LXX syntax release and its QC are complete on main (v1.1, 2026-12-30, cf10854): all 57 works, 601,565 words. Tags are automated and provisional. Do not repeat the tagging or the QC plan. v1.2, LXX glosses that follow the morphology, has a first version (see "v1.2" in `docs/restart.md`). v1.2.1 is live (2026-12-30): a transliteration in the word panel, a full-screen book selector, and LXX corrections saved in `public/lxx/*.xml` (edit the text there with `scripts/generate/lxx_text.py`; nothing corrects it at runtime). Since then (all live): grammar data for 2,060 more words, 2,669 low-confidence parses rechecked, syntax tags corrected in the worst flagged books, a BSB reverse interlinear in the English edition's Gloss mode, and a fixed alphabet rail in the Strong's lookup, tapping a BSB phrase to open its Greek or Hebrew word, lexeme lists installed with the app, a second and third round of tag corrections, Swete's verse numbers in all LXX books, and an LXX + NT dictionary with one glossed row per word that opens in its own window (two Strong's numbers always stay two rows), 186 corrected parsings, English for the Greek only books (World English Bible, or machine translation with a warning), and lines and paragraphs in the Greek text. Next is refining tags, morphology and glosses, the five-hour limit may be used up fully; start no new agent from 95% of the weekly limit and wrap up before it runs out (user, 2026-12-31) with at most 3 agents (progress and "Next." are in "After v1.2.1" in `docs/restart.md`). At either limit start nothing new and save the state. See [restart instructions](docs/restart.md#active-lxx-assignments).

See `AGENTS.md` for the agent-agnostic overview and `docs/restart.md` for cold-session continuation.

A reading-focused PWA for the Greek NT / Hebrew OT (Vite + React + TS). Data is
MACULA Lowfat XML; see `docs/adr/0001-day-one-decisions.md` (+ its amendments),
`docs/config.md`, and `docs/data-sources-and-licenses.md`.

## Verify before you claim "done"

Always: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

**Interactive UI must be exercised in a REAL browser, not just unit tests.**
Vitest runs in happy-dom, which does NOT faithfully simulate pointer/touch
drags, gestures, scrolling, focus, layout, or timing. Any feature that involves
those — **especially a bottom-sheet grabber / swipe-to-dismiss, long-press,
drag, scroll-into-view, or any pointer gesture** — is not "done" until a real
browser drag/gesture has been observed to work.

This is a standing rule because the sheet-drag handle was reported broken
*three times* after being "fixed" against green unit tests that never dispatched
the pointer sequence. When you add or change a gesture:

1. Write/keep a unit test for the pure logic (e.g. `tests/sheet-drag.test.tsx`),
   AND
2. Drive it in Chromium and watch it work.

### Real-browser check recipe (no repo dep added)

```bash
npm run build
npm run preview -- --port 4319 &            # serve the built app
npm install --no-save playwright-core       # library only; browser is preinstalled
# script: launch with the preinstalled binary + a mobile/touch context, then
# drive the gesture and assert the outcome:
#   chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
#                     args: ['--no-sandbox'] })
#   ctx = browser.newContext({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true })
#   ... page.mouse.move/down/move.../up on the target, then check the result
node your-verify-script.mjs                  # run it from the repo root so node resolves node_modules
pkill -f "vite preview"
```

The mobile/touch context matters: the sheet grabber is hidden ≥768px
(`.panel-sheet .grabber { display:none }`), so desktop viewports can't test it.

## Sheets & gestures

- `src/ui/useSheetDrag.ts` — swipe-down-to-dismiss. Binds pointermove/up
  listeners synchronously in `onPointerDown` on the pointer-captured element
  (an effect-based binding raced the drag). Every bottom sheet
  (Search, Strong's, Settings, mobile DetailPanel) uses it; if you add a sheet,
  wire it AND browser-test the drag.
- A sheet drags by its whole top strip (`DRAG_ZONE`: `.grabber, .search-frozen, .detail-top`). Spread `sheetProps` on the sheet itself. A drag starts after 8 px, so
  buttons there still tap; text fields never start one. Touch capture events bubble from the touched element: unit tests cannot show this, so drive real touch events.
- The grabber is a tall, full-width hit target with a small visual pill
  (`.grabber` / `.grabber::before`) — don't shrink the hit area back to the pill.

For the current deuterocanon handoff, see [restart](docs/restart.md#deuterocanon-handoff) and [English plan](docs/plans/english-deuterocanon.md).
