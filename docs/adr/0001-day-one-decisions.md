# ADR-0001 — Day-one decisions (GNT Reader)

Date: 2026-07-06
Status: Accepted

## Context

Build a reading-focused Greek New Testament / Hebrew Old Testament PWA. Two
repos serve as references only:

- `hutima/ScriptureDiagrammer` — source-data, lexical, morphology, PWA, and
  persistence ideas are reused; all diagramming is stripped.
- `hutima/R-learning` `.claude/skills` — project discipline (copied into this
  repo at `.claude/skills/`).

Reconnaissance was limited to the targeted file list in the task brief; the
findings are summarized in `docs/restart.md` (reuse/strip plan).

## Decisions

| Axis | Decision |
| --- | --- |
| Domain | Reading-focused GNT/OT PWA (no diagramming, no syntax editing) |
| Runtime | Node >= 20 (`.nvmrc`), browser ES2020+ |
| Stack | Vite 5 + React 18 + TypeScript 5, matching the reference app (proven combination for this exact deployment target) |
| Schemas | Zod for the reading-domain model and source-boundary validation |
| State | Zustand (single small store) |
| Persistence | `idb` (IndexedDB) for normalized chapter cache + reading position; `localStorage` for small UI prefs |
| Tests | Vitest + happy-dom; Testing Library for UI smoke |
| Test verb | `npm test` (Vitest run); `npm run typecheck`; `npm run lint` |
| Deploy target | GitHub Pages subpath — `base: './'` and relative paths everywhere |
| License (this repo) | CC0-1.0 for app code and original files (supersedes initial MIT choice; see `LICENSE` and `package.json`); third-party data provenance and required CC BY-SA 4.0 / CC BY 4.0 terms in `docs/data-sources-and-licenses.md` |

## Domain model (NOT ScriptureDiagrammer's KrDocument)

ScriptureDiagrammer's `KrDocument` is a syntax graph (nodes/relations/layout
hints) built for diagramming. It is rejected as this app's domain: too heavy,
and its value is in the syntax tree we do not display.

Instead: a flat reading model — `ReadingToken`, `ReadingVerse`,
`ReadingChapter` (see `src/domain/schema.ts`). Adapters walk the Lowfat XML
`<w>` leaves only, grouped by the per-word verse `ref` attribute, ordered by
fixed-width `xml:id`. The `<wg>` word-group hierarchy is ignored entirely.

What IS reused from ScriptureDiagrammer (by idea, reimplemented):

- Morphology vocabulary (case/gender/number/person/tense/voice/mood + `extra`
  bag for Hebrew `state`/`stem`/`type`) — `src/domain/schema/primitives.ts`.
- Lowfat "dialect" pattern: same walk, per-language leaf readers
  (`gnt-sblgnt.ts` + `lowfat.ts` Greek dialect, `macula-hebrew.ts` Hebrew).
- Book metadata tables (`GNT_BOOKS`, `OT_BOOKS` incl. macula-hebrew file-name
  quirks like Hosea's upper-case `HOS` code).
- Fetch strategy: bundled fixture → local `public/` path → upstream raw
  GitHub, first success wins; SW runtime-caches corpus responses cache-first.
- Strong's compact lexicon JSON (`{num: {l,t,g,k}}`) + ranked search
  (number/lemma/translit exact > prefix > gloss > KJV renderings).
- Accent-folding normalization for search (`foldAccents` idea).
- Hardened SW update flow (see below).

Explicitly rejected: KrDocument, SentenceConverter and the whole syntax graph,
layout/render engines, editor, discourse, sermon prep, contested registry,
guided mode, export (SVG/PDF/PNG), parallel English alignment (21 MB of data;
MVP uses token glosses instead), OpenText and Nestle1904 sources (SBLGNT only
for MVP; Nestle1904 is a possible follow-up).

### Why Lowfat (syntax-tree) files rather than a text-only corpus

Text-only editions of SBLGNT/WLC exist on GitHub, but the app deliberately
fetches the MACULA **Lowfat syntax-tree** files and reads only their `<w>`
leaves. Rationale (owner request, 2026-07-06): the Lowfat files carry the
morphology/gloss/Strong's attributes the reader needs anyway, AND retain the
full `<wg>` tree — so a future diagram/syntax view can reuse the exact same
cached corpus files with a new adapter, no data migration. The cost (larger
XML than plain text) is mitigated by the SW runtime cache and the
IndexedDB normalized-chapter cache.

## Data sources

- GNT: MACULA Greek SBLGNT Lowfat (Clear-Bible/macula-greek, CC BY 4.0;
  SBLGNT text © SBL, CC BY 4.0). One XML file per book; fetched on demand.
- OT: MACULA Hebrew WLC Lowfat (Clear-Bible/macula-hebrew, CC BY 4.0; WLC
  public domain). One XML file per chapter; fetched on demand.
- Strong's: compact JSON derived (via ScriptureDiagrammer) from the Open
  Scriptures machine-readable Strong's (CC BY-SA; Strong's 1890 public
  domain). Bundled (~1.2 MB), fetched on demand at runtime, never precached.
- Fixtures bundled for first-run/offline: John 1 (GNT), Genesis 1 (OT) —
  sliced from the sources above, provenance retained.
- English translation: none in MVP. If ever added: BSB or ASV only
  (copyright). Gloss mode uses token-level `gloss`/`english` attributes from
  MACULA data.
- Transliteration: Hebrew from source `transliteration` attribute; Greek has
  none in SBLGNT Lowfat → fall back to the token's Strong's entry translit;
  display "—" when unavailable. Never fabricate.

## PWA / service-worker policy

`vite-plugin-pwa` in `injectManifest` mode with a hand-written `src/sw.ts`,
registration hand-rolled in `src/pwa/pwa.ts` — the reference app's hardened
flow, adopted wholesale because it encodes a real production failure
(iOS standalone PWAs freezing on skipWaiting-at-install):

- Install precaches app shell and WAITS. **No `skipWaiting()` on install.**
- Update activates only from a user tap ("Refresh now" → `SKIP_WAITING`
  message), or a cold start. `clientsClaim()` on activate, never
  force-navigating.
- The page reloads only after a user-accepted update (`refreshAccepted` gate).
- Tradeoff recorded: users must tap to get updates — an update can be
  deferred indefinitely. Accepted: reader data is immutable corpus XML, so a
  stale shell is safe; freezing a reader mid-use is not.
- Runtime cache `corpus-v1`: cache-first for corpus XML + lexicon JSON only
  (immutable upstream data). Never precache the corpus.
- Cache/version discipline: bump the runtime cache name suffix in the same
  commit whenever the shape/URL scheme of cached data changes.

## Invariants (testable)

1. App shell loads offline after first visit (manual smoke, README checklist).
2. Build output contains no absolute-root (`/...`) asset URLs — GitHub Pages
   subpath must work (`vite.config.ts base: './'`; checked by test).
3. Manifest has name, short_name, icons (192+512), start_url, scope, display —
   checked by test.
4. Corpus XML and lexicon JSON are never in the precache manifest — checked by
   test on build output.
5. Loading a chapter never requires loading a whole testament into memory
   (per-book GNT / per-chapter OT fetch + IndexedDB normalized cache).
6. Fixture conversion stays stable: John 1:1 and Genesis 1:1 golden tests.

## Alternatives considered

- **generateSW (workbox) instead of injectManifest** — rejected: no control
  over the update flow that the reference app's failure log proves matters.
- **Porting KrDocument** — rejected (above).
- **Per-verse fetch granularity** — rejected: upstream ships per-book (GNT) /
  per-chapter (OT) files; anything finer means a proxy/preprocessing step.
- **Bundling whole John (12 MB) like the reference app** — rejected: task
  requires a tiny fixture; we slice John 1 only.
- **Preact/no framework** — rejected: React matches the reference patterns
  and team familiarity; bundle size is dominated by corpus data anyway.

## Consequences

- Any new corpus edition = new adapter dialect + source registry entry; the
  reading model does not change.
- Global (whole-testament) search must stream book-by-book/chapter-by-chapter
  with progress/cancel; MVP scopes search to selected book by default.
- The SBLGNT book XML is large (John ~12 MB); first open of a book on the
  network is slow. Mitigated by IndexedDB normalized-chapter cache and SW
  runtime cache; recorded as a known trap in `docs/restart.md`.

## Amendment — 2026-07-06: light syntax read (partial reversal of "ignore `<wg>`")

The MVP decision "adapters read only the `<w>` leaves; the `<wg>` hierarchy is
ignored entirely" is **narrowed**, not reversed. The adapter now also reads a
LIGHT slice of the `<wg>` tree per token: its grammatical **role** (own `role`,
else the nearest role-bearing `<wg>`) and its innermost **clause** (id + rule).

- What stays rejected: KrDocument, the full syntax graph, layout/diagram
  engines, discontinuous-group rendering. This is metadata on the flat reading
  token, not a tree.
- Why: the Lowfat files already carry `role` (s/v/o/io/p/vc/adv/aux) on words
  and groups plus clause constituency — enough to label a word's function and
  highlight its clause-mates in the reader, at negligible cost (an ancestor
  walk during the existing DOM parse).
- 2027-01-01: Greek participles also carry `participle = { use, role? }`, read from
  the groups above their own clause, because `role` is then only "v". It states what
  the MACULA tree marks; time, cause and the like are left to the reader. The LXX
  tags are not covered.
- 2027-01-01: words also carry `sentence`, their place in the source's
  `<sentence>`: its range, the word's clause, where that clause begins and ends, and its
  subject (the verb's `subjref`, else the subject in the clause, through `referent`).
  Tapping a word brackets each clause of the sentence; the tapped one has the role tints,
  the others are yellow, stronger where the subject is the same, with Greek finite verbs in
  orange, participles underlined and infinitives underlined with dashes (read from the parsing; Hebrew has none, by the user's choice). Clause depth is not shown: the tree can
  set a dependent clause beside the main one (Hebrews 1:3 ἐκάθισεν).
  In the Hebrew source a sentence is one verse, its links are `subjref` and `participantref`,
  and one to another chapter has no word to show. The LXX sentences are those its tags were
  made by; they have no subject links, so a subject is given only where it stands in the clause.
  The same noun repeated in a sentence counts as the same subject (John 1:1 λόγος).
- 2027-01-01: Greek NT pronouns carry `refersTo`, the words the source's `referent` links lead to,
  through other pronouns. Shown as the source has them; no rule of ours fills gaps.
- Model impact: `ReadingToken.syntax = { role?, clauseId?, clauseRule? }`
  (optional, open role codes). IndexedDB `DB_VERSION` bumped 1 → 2 so cached
  chapters re-parse (raw XML is SW-cached, so offline-safe).
- UX: default-on Settings toggle; tapping a word tints its clause by role and
  the detail panel shows the role + clause structure.

## Amendment — 2026-12-30: Greek transliteration is generated

The rule "Transliteration … Never fabricate" is **narrowed**. The word detail
heading now reads "word — transliteration", and SBLGNT Lowfat and Swete carry
no transliteration for the printed form.

- Greek (NT and LXX): generated from the surface form by a pure function
  (`src/io/transliterate.ts`, SBL general-purpose style). The mapping is
  deterministic, so it adds no unsourced analysis.
- Hebrew: unchanged. Only the source `transliteration` attribute is shown;
  without one the heading is the word alone.
- The Strong's transliteration of the lemma stays in its own row.

## Amendment — 2026-12-30: LXX text is modified and served locally

For the LXX only, the "upstream raw GitHub" fallback and "immutable upstream
data" no longer apply. `public/lxx/*.xml` holds GNT Reader's corrected Swete
text, is served only from the app's origin, and nothing corrects it at runtime.
File digests in the request URLs refresh cached copies. Changes are indicated as
CC BY-SA 4.0 requires (see `docs/data-sources-and-licenses.md`).

## Amendment — 2026-12-30: the lexeme files are part of the install

User decision: the lexeme lists should populate without waiting for a download,
also offline. The service worker now precaches five files, about 1.4 MB gzip
together: `lexicon/strongs-greek.json`, `lexicon/strongs-hebrew.json` and
`wordstudy/greek-lexicon-v1-{shared,nt,lxx}.json`. This amends the runtime-cache
rule and invariant 4 for these five files only. Corpus text and all other data
stay on demand. Changed data reaches users with the next app version, through
the precache revision.

## Amendment — 2026-12-31: English for the Greek only books

User decision: the "BSB or ASV only" rule stands for the 66 books. For the LXX books that the BSB lacks, the English is the World English Bible Updated
(public domain, words unchanged, verses numbered as in Swete). Where that has no text (Tobit in Sinaiticus, Odes, Psalms of Solomon, and the Old Greek of
Daniel, Susanna and Bel) it is a machine translation of the app's Greek, and a warning floats over the text while it is open.
Plan and state: `docs/plans/english-deuterocanon.md`.

## Amendment — 2027-01-01: textual variant notes

User decision: the Greek New Testament shows the SBLGNT apparatus (CC BY 4.0) as lettered notes. It compares printed editions, not manuscripts,
and the app neither translates nor judges the readings. The files are generated once and committed (`scripts/generate/sbl-variants.py`), and
fetched per book, so that no shell or book download grows for those who turn the notes off.

## Amendment — 2027-01-01: senses from Abbott-Smith

The Greek word details show the senses of Abbott-Smith's lexicon (1922, public domain) below the Dodson definition, which stays.
The entries were condensed by machine, then checked and corrected: the English is lightly modernized, some verses and details are
left out, and a few entries with dated or disputed judgments show only the short definition. One generated file
(`scripts/generate/abbott-smith.py`), fetched on demand and not precached.
