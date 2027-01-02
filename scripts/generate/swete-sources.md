# Swete supplementary sources

> **Status (2027-01-02):** Wong's `LXX-Swete-1930` (GPL v3) has been retired. All Septuagint corrections now rest on the public-domain printed Swete scans (`docs/review/lxx-scan-evidence.tsv`) and Jasinski (`CC BY-SA 4.0`).

## Local source

Christoph Jasinski, [LXX-Swete](https://github.com/sleeptillseven/LXX-Swete/tree/b54817435e4de153d045fd418385843b1bc716fa), edited from First1KGreek with corrections against manuscripts, is licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Credit Jasinski and the underlying Open Greek and Latin / Harvard College Library contributors, identify modifications, and distribute adaptations under the applicable share-alike terms. See the [First1KGreek Isaiah record](https://beta.perseus.tufts.edu/urn%3Acts%3AgreekLit%3Atlg0527.tlg048.1st1K-grc1%3A1/) for digital-edition attribution. Swete's historical printed edition is public domain in many jurisdictions. The digital transcription has its own license.

The local checkout is under `.generate-cache/lxx-syntax/jasinski`. Only `texts/DONE` files are consumed. SHA-256 pins in the module verify the exact file bytes from the revision above. No network access or git operation is performed. A changed or absent pinned file fails loading. The reader's own TEI is pinned separately at First1KGreek `eb81494731fd632f582c4b94634127bdbd596b43`, CC BY-SA 4.0. Both witnesses share transcription ancestry. Agreement is weak evidence of correctness, and disagreement may be an editorial variant. Consult the printed edition before changing reader text.

## Mapping and limits

`load(root)` takes the repository root and returns three-digit work IDs mapped to verse dictionaries. Values preserve the source Greek and punctuation. Numeric chapter labels and numeric or letter-suffixed verse labels retain their spelling. Duplicate labels, ranges and lettered chapters are withheld. The module does not infer missing text. The whitelist pairs only the same work and witness, and excludes Esther and Psalms pending a verified crosswalk. Esther has lettered additions and shifted numeric verses. Psalms has differing verse divisions and numbering. Theodotion and Old Greek are distinct. Never substitute one for the other.

The whitelist is a work-level identity check, not proof of verse alignment. Same labels may have different boundaries. Zephaniah has an extra witness key; Zechariah has one reader-only and two witness-only keys. Daniel OG has suffixed verses. Bel OG has two ranged lines which are withheld. Only compare shared labels after checking boundaries and substantial textual similarity. Exclude unshared keys from comparison: absence from a source file is not evidence of an omitted verse. Even shared keys can be shifted or combined. No automatic corrections are justified. `coverage(root)` inventories manifest entries, including blocked works and alternate witnesses. Its counts refer to exact labels, not textual matches. `reader_keys` comes from local extraction caches and is null when unavailable.

Run from the workspace with

    PYTHONDONTWRITEBYTECODE=1 python3 scripts/generate/swete_sources.py /path/to/GNTReader
    PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s scripts/generate -p 'test_swete_sources.py'

Local run against GNTReader found 59 manifest entries, 18 DONE files, 16 whitelisted works and 1,644 shared labels in the extracted reader caches. Three reader labels across whitelisted works lack a usable witness key. The other 41 entries lack DONE files, including distinct witnesses and blocked entries. The full inventory is available from the command above. Counts do not certify complete or independently proofread texts.

## Bible Hub research

[Bible Hub's Ruth page](https://biblehub.com/sepd/ruth/1.htm) identifies its Greek as LXX-Swete-1930, courtesy of Eliran Wong, links [NES-Swete-1930](https://github.com/eliranwong/NES-Swete-1930) with GPL v3 attribution, and says versification was modified to modern English texts. Section headings are Bible Hub's. [Psalm 64](https://biblehub.com/sepd/psalms/64.htm) illustrates altered numbering. Pages for Ruth, Psalms, Proverbs and Daniel were found in search. Full deuterocanonical coverage was not established. The standard [download page](https://biblehub.com/downloads.htm) does not establish a bulk license for this Greek edition.

[Bible Hub terms](https://biblehub.com/terms.htm) reserve site rights, disclaim implied licenses and require prior written consent for commercial use of the site or services. They link separate downloadable terms, which could not be retrieved during this review. [Bible Hub contact guidance](https://biblehub.com/contact.htm) directs permission requests for third-party material to its publisher. No scraping or bulk retrieval was performed. The historical text's age does not settle rights in the digital edition or website headings. Prefer a separately licensed source for automated work. The linked NES repository was unavailable. The separately located [Wong database](https://github.com/eliranwong/LXX-Swete-1930) is covered in [swete-wong.md](swete-wong.md). Its identity with Bible Hub’s modified text is unverified. Its numbering requires a crosswalk. [First1KGreek](https://github.com/OpenGreekAndLatin/First1KGreek/tree/eb81494731fd632f582c4b94634127bdbd596b43/data/tlg0527) is the existing licensed alternative. [Open LXX](https://openlxx.org/data/) supplies CC0 alternatives used by the reader for Ecclesiastes and Tobit Sinaiticus, with edition identity checked separately.

## Ruth regression

The three restored readings in Ruth 1:2 adapt the pinned Jasinski transcription under CC BY-SA 4.0, checked against Bible Hub’s displayed Swete. The evidence file records the short checked spans. The reader retains its own surrounding punctuation and spelling. The generator `swete_consensus.propose` uses only bounded edits with unique source contexts. The manual selection of checked spans is part of the evidence. Its output is applied in order. A lone witness, a protected verse needing further changes, or a mismatched anchor requires further review. Never apply the full round-trip output of `swete_compare` to the reader.
