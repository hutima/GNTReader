# Swete expansion

Baruch is the first additional work in the reader. The pinned [Swete TEI
work 050](https://github.com/OpenGreekAndLatin/First1KGreek/tree/eb81494731fd632f582c4b94634127bdbd596b43/data/tlg0527/tlg050)
and [OpenScriptorium morphology](https://github.com/OpenScriptorium/lxx-morph/tree/c91f6b1e8fb3ba37df701e6ae31f675ace71a2b2/db/seeds/lxx_morph)
support all five native chapters and 141 numbered verses. The reader indexes
the work as `tlg0527.tlg050.1st1K-grc1`, using 1050 as its internal book
number. Switching to Hebrew opens the Hebrew book picker. The display renders
the opening mixed-script small caps as Καὶ and retains the underlying source
verse for fingerprints. Baruch’s imported counts are:

| Metric | Before | After |
| --- | ---: | ---: |
| Numbered Swete verses | 0 | 141 |
| Greek word occurrences | 0 | 2,590 |
| Annotated occurrences | 0 | 2,282 (88.1%) |
| Occurrences with dictionary glosses | 0 | 2,127 (82.1%) |
| Occurrences linked to Greek NT | 0 | 1,938 (74.8%) |
| Distinct linked NT lexemes in Baruch | 0 | 313 |
| Distinct linked NT lexemes across supported works | 1,693 | 1,705 |

Genesis, Psalms, and Jeremiah retain their existing totals. Twelve NT-only
entries gain a verified Swete attestation. Their original NT source IDs
resolve through the new shared rows’ source membership.

## Pinned work inventory

The work IDs come from the [First1KGreek text-group tree](https://github.com/OpenGreekAndLatin/First1KGreek/tree/eb81494731fd632f582c4b94634127bdbd596b43/data/tlg0527)
and the edition attribution from its CTS metadata. The corresponding Rahlfs
seed names come from the pinned OpenScriptorium tree. A seed name establishes
that a book-level morphology file exists. The alignment column reports the
number of Swete verses with at least one proposed transfer and the share of
Swete words with a proposed analysis. These probes used the current reader
parser and automatic morphology alignment. A high percentage measures
transfer coverage. Release still requires reviewing matches, unmatched text,
variant witnesses and verse geometry. The released pilot rows include their
own reviewed corrections, which were outside the preliminary probe.

| CTS work | Work | Pinned Swete TEI suffix | Rahlfs seed | Verses with analyses / total · annotated words | Import note |
| --- | --- | --- | --- | --- | --- |
| `001` | Genesis | `grc1` | `genesis` | 1,409/1,523 · 79.5% | Released pilot with reviewed corrections. |
| `002` | Exodus | `grc1` | `exodus` | 1,018/1,160 · 81.1% | Review before release. |
| `003` | Leviticus | `grc1` | `leviticus` | 822/858 · 89.7% | Review before release. |
| `004` | Numbers | `grc1` | `numbers` | 1,115/1,285 · 78.8% | Review before release. |
| `005` | Deuteronomy | `grc1` | `deuteronomy` | 859/948 · 82.3% | Review before release. |
| `006` | Joshua | `grc1` | `joshua-vaticanus-b` | 579/661 · 77.2% | CTS metadata names Vaticanus and Alexandrinus. Audit manuscript-specific alignment before release. |
| `008` | Judges (Alexandrinus) | `grc1` | `judges` | 218/618 · 26.9% | Alexandrinus only in this pin. Compare witness-specific morphology and acquire the Vaticanus text separately. |
| `010` | Ruth | `grc1` | `ruth` | 80/85 · 82.3% | Review before release. |
| `011` | 1 Kingdoms | `grc1` | `1-samuel` | 679/769 · 77.1% | Review before release. |
| `012` | 2 Kingdoms | `grc1` | `2-samuel` | 609/695 · 75.2% | Review before release. |
| `013` | 3 Kingdoms | `grc1` | `1-kings` | 694/830 · 73.8% | Review before release. |
| `014` | 4 Kingdoms | `grc1` | `2-kings` | 626/721 · 74.3% | Review before release. |
| `015` | 1 Chronicles | `grc1` | `1-chronicles` | 582/922 · 58.4% | Low automatic coverage. Review divergence and versification before release. |
| `016` | 2 Chronicles | `grc1` | `2-chronicles` | 767/827 · 79.4% | Review before release. |
| `017` | 1 Esdras | `grc1` | `1-esdras` | 329/430 · 68.3% | Separate work from 2 Esdras. No WLC counterpart. |
| `018` | 2 Esdras | `grc1` | `2-esdras` | 462/649 · 72.6% | Single Swete work. Map openings separately to Ezra and Nehemiah if offering Hebrew switching. |
| `019` | Esther | `grc1` | `esther-greek` | 235/266 · 85.7% | Keep the prologue and Greek additions in their native order. Chapter numbers differ from reader indices. |
| `020` | Judith | `grc1` | `judith` | 334/339 · 88.7% | Review before release. |
| `021` | Tobit | `grc1` | `tobit` | 198/243 · 74.2% | Check the Vaticanus/Alexandrinus rendition against the separate Sinaiticus text and analyses. |
| `023` | 1 Maccabees | `grc1` | `1-maccabees` | 857/921 · 81.2% | Review before release. |
| `024` | 2 Maccabees | `grc1` | `2-maccabees` | 531/553 · 86.6% | Review before release. |
| `025` | 3 Maccabees | `grc1` | `3-maccabees` | 222/227 · 91.0% | Review before release. |
| `026` | 4 Maccabees | `grc1` | `4-maccabees` | 397/481 · 71.2% | Review before release. |
| `027` | Psalms | `grc1` | `psalms-lxx` | Released · 86.4% | Released pilot. Direct reader verses exclude five nested TEI verse elements in the Psalm 3 headings. Preserve Psalm 151. |
| `028` | Odes | `grc1` | `odes` | Blocked | Odes IVa and IVb and the division at Ode XIV require structural handling. |
| `029` | Proverbs | `grc1` | `proverbs` | 883/928 · 90.5% | Review before release. |
| `030` | Ecclesiastes | Metadata only | `ecclesiastes` | Blocked | CTS metadata only. A pinned Swete transcription must be acquired. |
| `031` | Song of Songs | `grc1` | `song-of-solomon` | 100/116 · 79.7% | Review before release. |
| `032` | Job | `grc1` | `job-lxx` | 976/1,077 · 83.4% | Review before release. |
| `033` | Wisdom of Solomon | `grc1` | `wisdom` | 389/424 · 86.9% | Pinned TEI chapter labels jump from 14 to 16 and end at 20. Verify against the print edition before mapping. |
| `034` | Sirach | `grc2` | `sirach` | 1,227/1,369 · 83.0% | Swete is grc2. The grc1 file is Hart’s Codex 248 transcription. |
| `035` | Psalms of Solomon | `grc1` | `psalms-of-solomon` | 178/332 · 52.7% | Low automatic coverage. Review verse segmentation and source differences. |
| `036` | Hosea | `grc1` | `hosea` | 193/197 · 88.5% | Native chapter identity before adding any Hebrew counterpart map. |
| `037` | Amos | `grc1` | `amos` | 138/146 · 84.9% | Review before release. |
| `038` | Micah | `grc1` | `micah` | 99/105 · 83.6% | Review before release. |
| `039` | Joel | `grc1` | `joel` | 68/73 · 86.1% | Preserve the three Swete chapter labels. Review the Hebrew chapter boundaries separately. |
| `040` | Obadiah | `grc1` | `obadiah` | 19/21 · 82.8% | Review before release. |
| `041` | Jonah | `grc1` | `jonah` | 48/48 · 91.9% | Recommended next import. All 48 verses receive analyses in the probe. |
| `042` | Nahum | `grc1` | `nahum` | 46/48 · 92.1% | Review before release. |
| `043` | Habakkuk | `grc1` | `habakkuk` | 54/56 · 91.3% | Review before release. |
| `044` | Zephaniah | `grc1` | `zephaniah` | 48/51 · 88.0% | Review before release. |
| `045` | Haggai | `grc1` | `haggai` | 35/37 · 87.0% | Review before release. |
| `046` | Zechariah | `grc1` | `zechariah` | 200/210 · 85.6% | Review before release. |
| `047` | Malachi | `grc1` | `malachi` | 52/55 · 83.2% | Review before release. |
| `048` | Isaiah | `grc1` | `isaiah` | Blocked | At 32:1 the TEI has a preceding verse division labeled head. Handle it as a heading. The grc2 file is Ottley’s edition. |
| `049` | Jeremiah | `grc1` | `jeremiah-lxx` | 1,242/1,293 · 88.0% | Released pilot. Retain its displaced oracles and chapter-opening Hebrew mapping. |
| `050` | Baruch | `grc1` | `baruch` | 134/141 · 88.1% | Released in this proposal. Native chapter and verse labels, separate LXX-only reader ID. |
| `051` | Lamentations | `grc1` | `lamentations` | 136/150 · 82.4% | Review before release. |
| `052` | Letter of Jeremiah | `grc1` | `letter-of-jeremiah` | Blocked | Swete puts 72 verse divisions directly under the work. Support a chapterless native reference. |
| `053` | Ezekiel | `grc1` | `ezekiel` | 1,188/1,262 · 86.7% | Review before release. |
| `054` | Susanna (Old Greek) | `grc1` | `susanna` | 36/46 · 75.1% | Separate Old Greek work. |
| `055` | Susanna (Theodotion) | `grc1` | `susanna-theodotion` | 62/64 · 87.9% | Separate Theodotion work. |
| `056` | Daniel (Old Greek) | `grc1` | `daniel` | 393/416 · 87.6% | Separate Old Greek work. |
| `057` | Daniel (Theodotion) | `grc1` | `daniel-theodotion` | 394/412 · 87.8% | Separate Theodotion work. |
| `058` | Bel and the Dragon (Old Greek) | `grc1` | `bel-and-the-dragon` | 29/35 · 73.8% | Separate Old Greek work. |
| `059` | Bel and the Dragon (Theodotion) | `grc1` | `bel-and-the-dragon-theodotion` | 27/36 · 64.3% | Separate Theodotion work. |
| — | Judges (Vaticanus) | Outside pinned text set | `judges-vaticanus-b` | Blocked | Acquire a pinned transcription of the separate witness. |
| — | Tobit (Sinaiticus) | Outside pinned text set | `tobit-sinaiticus` | Blocked | Acquire a pinned transcription of the separate witness. |
| — | Enoch (Greek fragments) | Outside pinned text set | No matched seed | Blocked | Volume III includes Greek fragments. Pin a licensed edition-faithful transcription and preserve the fragment references. |

Swete’s [Volume III preface](https://www.ccel.org/ccel/swete/lxx3/htm/iii.htm)
identifies the Enoch and Odes material and describes the Greek fragments.
The First1KGreek text-group pin lacks working text files for some items in
the print edition. Track those as source gaps until a verified transcription
and redistribution terms are available.

## Import and validation

1. Find the full CTS edition URN and check the TEI publication metadata.
   Record a pinned commit and attribution in the source registry. Verify
   that the Rahlfs source uses the intended work and witness.
2. Compare the TEI’s native chapter and verse labels with the printed
   edition. Check nested sections, prologues, headings, suffixes and repeated
   labels. Preserve the labels in citations and cache references. Use a
   distinct edition-native work ID for Greek-only works or parallel versions.
   Reserve a distinct reader number for LXX-only works and map to Hebrew only
   after verifying chapter openings. Keep single-chapter and chapterless
   citations distinct.
3. Register the work and matching morphology seed in `LXX_WORKS`. Extend
   the pinned filename handling when the Swete edition uses a suffix other
   than `grc1`. Register special label handling only after comparing the
   actual TEI. Add exact, fingerprint-compatible corrections for reviewed
   cases. Leave ambiguous alignments or source gaps as unannotated Greek.
4. Run `npm run generate:lxx -- WORK`,
   `npm run generate:lxx-glosses -- WORK`, and
   `npm run generate:lxx-crosswalk`. Review coverage by work, the changed
   lexeme identities, real examples, and the combined lexicon source IDs.
   Rerun generation against the same pins and check for byte-identical
   output. Record attribution for Swete (CC BY-SA 4.0), OpenScriptorium,
   MACULA/SBLGNT and TBESG (CC BY 4.0), and the Berean gloss column
   (public domain). Keep TBESG source rows at the source.
5. Run typecheck, lint, tests, production build and the Ubuntu 24.04
   Chromium workflow. Exercise Original/Both/Gloss, parsing, source labels,
   a verified NT link, Hebrew fallback and a cached offline reopen.

Import Jonah next. The short Swete work has 48 verse divisions, all receive
analyses, and 992 of 1,079 word chunks align in the probe (91.9%). Compare its
native chapter openings with the Hebrew reader before enabling the edition
switch for Jonah. For the next LXX-only book, 3 Maccabees and Judith have the
strongest combination of text readiness and automatic verse coverage in
the inventory.
