# Swete wave tools

Works with any agent runtime (Claude, ChatGPT/Codex, Gemini, or a human). Nothing here calls a model.
The scripts write prompt files and validate answer files. The agent you are using supplies the workers.

The XML in `public/lxx/` holds the final text; nothing corrects it at runtime. `scripts/generate/lxx-scan-corrections.json`
records the differences from the scan (nothing replays it). To read or edit a verse outside a wave use `scripts/generate/lxx_text.py`
(`show`, `set`, `insert`; see its docstring), then regenerate the work.

Run everything from the repository root. All in-progress state is on disk under `.generate-cache/lxx-syntax/`
(git-ignored, on this machine only), so one agent can stop and another can continue.

The tagging and its QC are finished. Do not repeat them. Use this procedure only for new, confirmed text or tag errors.

LXX syntax release and its QC are complete on main (v1.1, 2026-12-30, cf10854): all 57 works, 601,565 words. Tags are automated and provisional.

## Release cache check

Vite hashes each LXX book’s XML, morphology and syntax at build time (FL-009).
Generate all assets before building. Check both the Pages run and an upgraded
reader using the smoke steps in docs/restart.md. A successful push alone
does not establish that the live site has updated.

## Check for an unfinished wave first

```bash
git status -sb && git log -n 5 --oneline
python3 -B scripts/generate/swete_wave/wave.py status
```

`status` lists each unfinished wave and the batches that still lack a valid `.out.json`. Progress by book is in
`docs/restart.md` (the record at the end) and `lxx-syntax-progress.json` (`swete.waves`, `swete.next`).
Uncommitted changes in `public/lxx/`, `scripts/generate/lxx-scan-corrections.json` or `public/lxx-morph/` belong to the open wave. Do not discard them:
finish that wave. Run only one orchestrating agent at a time, and at most 3 workers in total, with no nested workers.

## Orchestration

One lead agent plans, runs the tools and checks. Workers only tag or judge. This works the same in every runtime.

- The lead stays thin. It never tags a whole batch itself and never reads whole batches, prompt files or worker logs: it reads what
  `wave.py check`, `tag_lint.py` and `tag_compare.py` print, cut to a few hundred characters a line.
- Workers use the cheapest model that passes those checks. Do not use the lead's own model for tagging if a cheaper one is available.
- At most 3 workers in total, none nested. Give a small model ONE tag batch per worker (4 review batches are fine): in wave 13 its first
  batch had 0-7% drift, its second and third 10-68%, and those had to be redone. A returned batch must show drift under 5% in `tag_lint.py`; if one half is far
  above that, back up the output, have a fresh worker redo only that half, and fix scattered sentences with `splitclause.py D/BATCH ID 'A..B' 'A..B=role'`.
  Read a sample too: workers have changed single words just to silence a flag (GENP). Do not edit a batch before its worker has reported.
  No two workers get the same batch. List the running workers before each launch.
- The whole worker prompt is: the repository root, "read and follow" the brief, the directory D, the batch names in order, "no other agents, no git,
  no script may choose tags". The brief holds the rest. Do not paste Greek text, the README or project history into it.
- When a worker returns: run `verify_batch.py D/BATCH` (new books; it renumbers clauses, runs check and lint and prints a sample to read) or the three checks, correct single sentences with `settag.py D/BATCH ID "1s*3 1v"`, note its token count,
  then give the next group to a new worker. Do not poll a running worker.
- A runtime without workers does the same job one batch at a time, in a fresh context per group of batches if it can.
- A runtime without file tools can be given `BATCH.prompt.txt` as the whole prompt. Save its JSON answer as `BATCH.out.json`.

Briefs: `review-brief.md` for text differences (batches such as `012_v00`; code aligns each verse with Wong and places the edits, the worker only
accepts or rejects), `tag-brief.md` for syntax tags (a directory D and batches such as `010_wave3_c0000`). `resolve.py` / `resolve-brief.md` is the
older free-form method. Workers misplaced words with it, so do not start new books with it.

Helpers: `wit.py WORK/VERSE` prints a verse beside both witnesses, `show.py D WORK REGEX` prints tagged sentences, `settag.py` corrects one.

## A text-fix wave (compiled books)

```bash
T=scripts/generate/swete_wave
python3 -B $T/review.py prep 012             # writes .generate-cache/lxx-syntax/swete-plans/review-work/012_v*.prompt.txt
python3 -B $T/review.py gaps 012             # extra batch 012_vg: verses our XML files under a neighbour's number.
#   Lines marked ABSENT are missing from our text: restore them with `lxx_text.py insert`.
#   workers answer each batch, then:
python3 -B $T/review.py check 012_v00 012_vg
python3 -B $T/review.py audit 012_v00        # read every line. "DEL[n% also in V]" = n% of the deleted text survives at V;
#   a low figure means real text would be lost (verses in 012_vg are decided there instead). "DUP" = the inserted passage
#   already stands in that verse or a neighbour: reject it unless it is a formula the text really repeats.
python3 -B $T/review.py fix 012_v00 accept 20 35   # change a verdict (accept|reject)
python3 -B $T/review.py fix 012_v00 set 20 'TEXT'   # accept with corrected wording when the witness has a typo
python3 -B $T/review.py stray 012            # verses the planner skipped (lettered, renumbered, accent-only slips). Code accepts the
#   obvious ones (012_va). Workers answer 012_vs if it exists; then audit it too.
python3 -B $T/tidy_stray.py 012               # after 012_vs is answered: fixes the mistakes workers make on these by rule
python3 -B $T/review.py hand 012 14:27 'FULL VERSE'   # badly damaged or empty verses, e.g. ones holding only a chapter numeral
python3 -B $T/review.py finish 012           # appends accepted edits to swete-plans/012-resolved.json
python3 -B $T/attest.py 012                  # review every flagged edit against the full verse
python3 -B $T/wave.py start wave4 012        # new wave name each time
python3 -B $T/losses.py wave4 012            # before tagging: text lost or doubled across the whole book. Fix any real loss
#   or repeat with patch.py (it updates the XML, the record and the resolved file), also run `patch.py --punct 012`,
#   then `wave.py resume wave4 012` and check again.
#   workers tag .generate-cache/lxx-syntax/swete-wave-backup/wave4/work/*, then:
python3 -B $T/wave.py finish wave4 012       # must print errors {}
```

If `start` stops on a stale reviewed correction, edit `scripts/generate/lxx-corrections/<work>.json` as reported and
run `wave.py resume` with the same arguments. `finish` preserves the `010` and `041` pilot batch boundaries.

Then bump `CORPUS_CACHE` in `src/sw.ts`, record the wave, verify, and commit:

```bash
python3 $T/ledger.py '{"wave":"wave4","kind":"fix","works":["012"],"tokens":{"label":12345},"note":"short result"}'
$T/verify.sh                                 # must end with ALL GREEN
```

While a wave is open, `test_swete_repack.py` can fail because text and checkpoints differ. It must pass after `finish`.
Tests with hard-coded snippets of a corrected verse may need the full source verse.

`ledger.py` updates the progress JSON, `docs/restart.md` and `AGENTS.md`. Use `kind` `fix`, `base` or `syntax`.
Omit `tokens` when the runtime does not report them. Use `'{}'` to re-render only, and
`'{"resolved":["012"],"tokens":{...}}'` after resolving a book. Stage named files only, commit, and push to `origin/main`.

## Avoid paying twice

Tagging costs about 270,000 small-model tokens per batch as measured in waves 13-14 (about 3% of a five-hour window, lead included; older notes say 80,000). Everything else is nearly free, so the text must be final first. Before launching workers,
multiply the batches by that figure and compare that with what is left of the usage limit. Work in this order:

1. Before `wave.py start`: `review.py finish`, `attest.py WORK`, `scan.py --plan WORK`, `doubles.py --plan WORK`. Read every line, including the
   verse as it will stand, against Wong. Edits not yet applied are removed from `WORK-resolved.json`, not undone later.
2. After `start`: `pending.py WORK...`, `patch.py`, one `resume`, then `losses.py`, `scan.py`, `doubles.py` again.
   `stops.py --queue WORK...` before `pending.py` finds commas the scan misread as full stops: they split sentences, so they must go before tagging.
3. `wave.py reuse` (or `tagprep`) runs `scan.py` and `doubles.py` itself and refuses to write tag work while damage remains.
4. Workers get batches only after that. Read `tag_lint.py` on each returned batch and correct single sentences yourself. Do not
   send a batch back for a handful of mistakes, and never have a whole batch redone that agrees 85% or more with the old tags.
5. Text damage found after tagging goes to `pending-patches.json` for the next wave with that book, unless it changes words.
6. Wong prints lettered verses (36:4a) inside the main verse. If our text has the lettered verse, reject the insertion.
7. Run a tool on one book before running it on twelve, and copy `swete-plans/` before any `finish`.
8. Text damage found after tagging but before `finish`: `port.py save`, fix with `patch.py`/`pending.py`, `wave.py resume`, `port.py fill`.
   The finished tags are carried over and only sentences whose words changed need tags. `carry.py` finds a verse that repeats the last word of the one before.
9. Do not redo finished steps. `review.py finish` has been run for every remaining book, `wave.py reuse` runs once per wave, and an answered
   batch that prints OK is never tagged again. `wave.py status` shows what is really missing.

## New books

1. Base text: `review.py`, then `wave.py start` (no tagging happens for books without checkpoints), ledger kind `base`.
2. Syntax, only after every base text has shipped: `wave.py tagprep 042`, workers tag `.generate-cache/lxx-syntax/tag-work/`,
   then `wave.py taginstall 042`, ledger kind `syntax`.

## Standards

- Printed Swete scans on archive.org (`theoldtestamenti00unknuoft`, `oldtestamenting02swet`, `oldtestgreek00unknuoft`) first, Jasinski (`CC BY-SA 4.0`) second. Wong's `LXX-Swete-1930` (GPL v3) is retired. Never supply a reading from memory.
- Third source: only when the printed scans and Jasinski cannot settle an uncertain reading (for example damaged type or conflicting printings), check another public-domain or permissively licensed online LXX text or English translation, and use it only as a tiebreaker between readings that fit the damaged Swete text. Name the source in the commit or wave note. Never replace a sound Swete reading with another edition's.
- Do not commit external text dumps, plans, scan images, or anything under `.generate-cache/`.
- Worker reports are not proof. Read the `attest.py` flags and sample the tags before finishing a wave.

## Known follow-ups

- Catch-up wave, tags: `old_tag_audit.py` finds sentences whose old tags are implausible although their text never changed (about 600 of 28,490 on
  2026-12-30, mostly `024`-`026`, `033`, parts of `001`, `002`, `016`). Retag only those sentences, never whole books. Also correct the
  clear mistakes `tag_lint.py` shows in the wave 3-4 tags (`τίς ὁ Δαυείδ` all `s`, `ὄνομα τῷ ἑνὶ Βαανά` all `s`).
- Catch-up wave, text: previously recorded fixes for shipped books wait in `pending-patches.json`; they include the damaged chapter openings of
  `011`, `013` and `014`. By hand: add `011` 8:22 from the printed Swete scan with `lxx_text.py insert` (it was fused into 8:21, which its patch cuts back);
  `013` 14:1 holds only the chapter numeral `XIV` (Swete has no 14:1-20 there).

- `.generate-cache/lxx-syntax/pending-patches.json` lists `[work, verse, before, after]` fixes found while checking reviewed books.
  Apply each with `patch.py` right after `wave.py start` for that book, then `wave.py resume`.
- Mechanical scan damage left in waves 2-5, for the catch-up wave: capitals inside words (`ἸωσὴΦ`), final sigma inside words (`προςώπου`),
  medial sigma at word end (`ὄροσ`), doubled punctuation (`,.`). No letters change, so `wave.py reuse` keeps the tags.
- Do not bump `morphologyRevision`: file digests in the download URLs refresh readers' devices.

- Catch-up wave for works applied before `stray` existed: run `review.py stray` on `010`-`014`, `027`, `036`-`038`, `041`.
- `stops.py` found about 380 misread full stops in shipped books, 244 of them in the Psalms (`027`), not queued. Each fix joins two sentences, which must then be
  retagged (roughly 6-8 batches in all). Fix them after the initial syntax pass (approved 2026-12-30). Those of `042`-`059` are queued: they cost nothing extra.
- Restore the earlier, better tags for `011` 30:27 (S1250, dative list is `io`) and `012` 4:2 (S149): only accents had changed there.
  The old tags are in `swete-wave-backup/wave4/.generate-cache/lxx-syntax/chunks/`.
- `tag_lint.py D/BATCH...` finds tags that pass the word count but call a predicate a subject. Run it on every returned batch
  before `wave.py finish`; send flagged sentences back when a batch is well above 5%. Waves 2-4 were shipped without it:
  lint their retagged sentences in the catch-up wave.
- `finish` prints an error for `028` (14:37 has no word data).
  It was so before wave 7. Every other book must print `errors {}`.
- `tag_compare.py WAVE BATCH...` shows where new tags differ from the old ones although only accents changed; `--restore` puts old tags back.
- User decision (2026-12-30): after `losses.py` is clean and before tagging, run `wave.py reuse WAVE WORK...`. It keeps old tags where only accents
  or capitals changed and punctuation and grammar data match, as an answered `_r0000` batch, and repacks the rest as `_cNNNN` batches.
  Never run `wave.py resume` after it: that writes the `_b` batches again. If you must, delete the `_r` and unanswered `_c` files first.

## Checks added in the 2026-12-30 QC

`tag_lint.py` misses three kinds of tagging error. Run these on every worker batch or book as well:

- `python3 -B scripts/generate/swete_wave/twoverb.py BATCH...` lists clauses that hold two verbs (only `aux` + `v` may share one).
- `python3 -B scripts/generate/swete_wave/speech.py BATCH...` lists quoted speech that shares the clause of its verb of saying.
- `python3 -B scripts/generate/swete_wave/slips.py` reads all stored checkpoints and lists sentences whose tags slipped along the words
  (a finite verb without a verb tag, or `καὶ` tagged as a verb). It should report 0 sentences with two or more.

Workers also tag names without a case ending (`Ἐλεισαῖε`, `Γιεζεὶ`) as `adv` when they are the subject. Say so in the prompt.
