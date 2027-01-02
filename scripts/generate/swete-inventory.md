# Swete comparison inventory

> **Retired witness (2027-01-02):** Wong's `LXX-Swete-1930` (GPL v3) has been retired. All Septuagint corrections now rest directly on the public-domain printed Swete scans (`docs/review/lxx-scan-evidence.tsv`) and Jasinski (`CC BY-SA 4.0`). This document describes the legacy local inventory module only.

`swete_inventory.load(root)` returns reader work IDs mapped to full Wong
labels (for example `Rut.1:2`) and diplomatic text. Dictionary insertion order
follows the Wong versification file. `inspect(root)` also returns counts,
edition agreement diagnostics and withheld labels. This is local comparison
material. Wong's repository has GPL-3.0 terms. See `swete-wong.md` for provenance
and redistribution considerations.

## Crosswalk

The complete work-to-code crosswalk is in `CROSSWALK`. The reader IDs refer to
the pinned Swete exports, including staged and partially reviewed works.
The codes identify the Wong text to compare, even where reader numbering differs.

| Reader | Wong | Notes |
| --- | --- | --- |
| 001–006 | Gen, Exo, Lev, Num, Deu, Jos | Pentateuch and Joshua |
| 008, 010 | Jdg, Rut | Judges and Ruth |
| 011–016 | 1Sa, 2Sa, 1Ki, 2Ki, 1Ch, 2Ch | Greek Kingdoms and Chronicles |
| 017–019 | 1Es, Ezr + Neh, Est | 2 Esdras combines Ezra and Nehemiah. Esther additions may lack a Wong counterpart. |
| 020–026 | Jdt, Tob, Tbs, 1Ma, 2Ma, 3Ma, 4Ma | Tobit and Sinaiticus remain separate |
| 027–035 | Psa, Ode, Pro, Ecc, Sol, Job, Wis, Sir, Pss | Odes and Wisdom have numbering differences. Reader 030 has duplicate labels. |
| 036–047 | Hos, Amo, Mic, Joe, Oba, Jon, Nah, Hab, Zep, Hag, Zec, Mal | Twelve Prophets |
| 048–053 | Isa, Jer, Bar, Lam, Epj, Eze | Letter of Jeremiah has chapterless reader labels |
| 054–059 | Sus, Sut, Dan, Dat, Bel, Bet | Old Greek and Theodotion remain separate |

The Wong `1En` (Enoch) and `Sip` (Sirach prologue) have no separate reader
work in this inventory. The prologue is not Sirach chapter 1. No reader is
filled with another recension when its own witness is absent. Esther and other
works can have reader-only material. The loader does not manufacture missing text.

## Checks and limits

The loader uses the pinned Wong reader in `swete_wong`, checks all 57 export
identities and their XML hashes, and checks Greek agreement against the
reader's `base` field. Agreement is the mean per-verse Dice score of sets of
accent-stripped lowercase Greek words at corresponding labels. It is a guard
against mistaken edition mappings. It does not establish verse equivalence.
For diagnostics only, Nehemiah chapter numbers are offset by ten and the
Letter's chapter prefix is removed. A mapping requires at least five comparable
verses and mean agreement of 0.65. Differences in numbering and content remain
for review.

All unambiguous Wong labels are returned, including labels absent from the
reader and reader-protected verses. Full labels retain book codes, so the two
parts of 2 Esdras cannot collide. Labels flagged ambiguous by `_witness` are
withheld because duplicate or incomplete word ranges cannot be represented
reliably by its dictionary. The report lists these labels per work. The pinned
cache yields 29,578 returned labels and 580 withheld labels across 57 works.
These are comparison texts and are never applied to reader data.

## Verification

Install these files alongside `swete_wong.py` in `scripts/generate`. Run the
integration test with the local repository path and bytecode writing disabled.

    GNTREADER_ROOT=/path/to/GNTReader PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s scripts/generate -p test_swete_inventory.py

Without `GNTREADER_ROOT`, the cache integration test is skipped.

## Reproduce the audit

Run from the repository root after caching pinned First1KGreek XML and the two Git checkouts in `.generate-cache/lxx-syntax/`. Use `jasinski` for [Jasinski](https://github.com/sleeptillseven/LXX-Swete) at `b54817435e4de153d045fd418385843b1bc716fa` and `wong` for [Wong](https://github.com/eliranwong/LXX-Swete-1930) at `1d3efc3c63bd384a4f3f07ed37eef54b0d45ac33`.

    node --import tsx scripts/generate/swete-export.ts
    python3 -B scripts/generate/swete_audit.py --root .
    SWETE_REPO=$PWD GNTREADER_ROOT=$PWD python3 -B -m unittest discover -s scripts/generate -p 'test_swete*.py'

Each report under `.generate-cache/lxx-syntax/swete-audit/` includes source labels and mappings, anchored gaps on both sides, exact reader contexts and local witness proposals. Insertion means the comparator has additional text. Omission means the comparator lacks reader text. Unmatched runs can reflect missing coverage, multiple verse divisions, or a failed alignment. Do not equate a gap with a confirmed omission. Consensus counts include capitalization and other editorial differences. Never publish cache reports or copy the Wong text into the reader. Record applied changes and their provenance separately.
