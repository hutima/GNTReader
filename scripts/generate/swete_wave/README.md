# Swete wave tools

Works with any agent runtime (Claude, ChatGPT/Codex, Gemini, or a human). Nothing here calls a model.
The scripts write prompt files and validate answer files. The agent you are using supplies the workers.

Run everything from the repository root. All in-progress state is on disk under `.generate-cache/lxx-syntax/`
(git-ignored, on this machine only), so one agent can stop and another can continue.

## Pick up where the last agent stopped

```bash
git status -sb && git log -n 5 --oneline
python3 -B scripts/generate/swete_wave/wave.py status
```

`status` lists each unfinished wave and the batches that still lack a valid `.out.json`. Progress by book is in
`docs/restart.md` (LXX section) and `lxx-syntax-progress.json` (`swete.waves`, `swete.next`).
Uncommitted changes in `src/io/lxxManifest.ts` or `public/lxx-morph/` belong to the open wave. Do not discard them:
finish that wave. Run only one orchestrating agent at a time, and at most 3 workers in total, with no nested workers.

## Workers

Give a worker the brief and its batch names. Use an inexpensive capable model.

- Text differences: `review-brief.md`, batches such as `012_v00` (up to 4 per worker). Code aligns each verse with Wong and
  places the edits. The worker only accepts or rejects them. (`resolve.py` / `resolve-brief.md` is the older free-form
  method. Workers misplaced words with it, so do not start new books with it.)
- Syntax tags: `tag-brief.md`, a directory D and batches such as `010_wave3_b0000` (about 2-4 per worker).

A runtime without file tools can be given `BATCH.prompt.txt` as the whole prompt. Save its JSON answer as `BATCH.out.json`.

## A text-fix wave (compiled books)

```bash
T=scripts/generate/swete_wave
python3 -B $T/review.py prep 012             # writes .generate-cache/lxx-syntax/swete-plans/review-work/012_v*.prompt.txt
#   workers answer each batch, then:
python3 -B $T/review.py check 012_v00
python3 -B $T/review.py finish 012           # appends accepted edits to swete-plans/012-resolved.json
python3 -B $T/attest.py 012                  # review every flagged edit against the full verse
python3 -B $T/wave.py start wave4 012        # new wave name each time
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

## New books

1. Base text: `review.py`, then `wave.py start` (no tagging happens for books without checkpoints), ledger kind `base`.
2. Syntax, only after every base text has shipped: `wave.py tagprep 042`, workers tag `.generate-cache/lxx-syntax/tag-work/`,
   then `wave.py taginstall 042`, ledger kind `syntax`.

## Standards

- Wong first, Jasinski second. Never supply a reading from Rahlfs, Brenton, the MT or memory.
- Do not commit Wong text dumps, plans or anything under `.generate-cache/`.
- Worker reports are not proof. Read the `attest.py` flags and sample the tags before finishing a wave.
