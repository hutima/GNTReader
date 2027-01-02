# Wong local comparison (retired)

> **Retired witness (2027-01-02):** Wong's `LXX-Swete-1930` (GPL v3) is no longer used as a source or witness for GNT Reader. All Septuagint corrections were verified against the public-domain printed Swete scans (`docs/review/lxx-scan-evidence.tsv`). This file documents the legacy local-only loader kept for existing unit tests.

`swete_wong.load(root)` returns three-digit reader work IDs mapped to reader verse labels and Wong Greek. `inspect(root)` also returns a report for all 57 exports. This is comparison data only. No reader files are changed.

The local [Eliran Wong LXX-Swete-1930](https://github.com/eliranwong/LXX-Swete-1930) checkout is pinned to 1d3efc3c63bd384a4f3f07ed37eef54b0d45ac33. The loader checks the checkout ref, SHA-256 of the source files, sequential word IDs in all three word tables, and reader XML hashes and revision. The CSV files are tab-delimited. Verse starts delimit words up to the next start. Greek is joined with spaces and source punctuation is retained. Empty word slots and repeated labels are withheld. The final source verse extends to the end of the word table.

## Coverage and uncertainty

The conservative crosswalk enables Ruth and the Twelve only. The local cache yields 85 shared labels for Ruth and 73 for Joel, and 1,131 shared labels across 13 enabled works. Ruth 1:2 is protected in the reader export and remains marked as such in the report. The report lists unshared labels, withheld labels and protected reader verses separately.

Other works remain unverified. In particular Judges has an Alexandrinus reader witness, Esther has additions and shifted labels, Psalms has differing divisions, and Daniel, Susanna and Bel have distinct Greek and Theodotion witnesses. Wong's general Swete attribution does not establish these identities. Other books need edition and versification checks before enabling them. Even shared labels in enabled works do not prove identical verse boundaries. Inspect the text and printed edition before proposing corrections. The local witness may share transcription ancestry or editorial changes with the reader.

## License

The cached Wong repository includes GPL version 3. Use this witness for local comparison only. No Wong text is incorporated into reader data by this loader. Review GPL obligations before any redistribution. The README credits Eliran Wong, Pasquale Amicarelli and James Tauber for the digital work based on Swete.

## Verification

From this output directory's root, run with the repository path as `GNTREADER_ROOT` and `PYTHONDONTWRITEBYTECODE=1`.

    python3 -m unittest discover -s scripts/generate -p test_swete_wong.py

The integration test is skipped without GNTREADER_ROOT.
