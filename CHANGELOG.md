# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/). Entries are written
at PR time, never reconstructed; cite FL-NNN / ADR-NNNN where relevant.

## [Unreleased]

- The word details of a Greek New Testament word, and of a Septuagint word with a sure New Testament match, list its senses from Abbott-Smith's lexicon (1922, public domain) below the definition, with verses that open on a tap. The English is lightly modernized, some verses and details are left out, and a few entries with dated or disputed judgments show only the short definition.
- Participles and infinitives in the tapped word's clause are underlined too, over their role color: with ὅς tapped in Hebrews 1:3, ὢν has its solid line.
- Variant notes of Mark 1:1, 1:40 and Hebrews 9:19: the Byzantine text adds its words too; the notes read as if it had them in place of the word printed here.
- Tapping a pronoun in the Greek New Testament puts a blue outline around the word it refers to, whatever the pronoun's role: ὃν in Hebrews 1:2 outlines υἱῷ. It follows the "Syntax highlight" setting, and the highlight guide (ⓘ) explains it.
- On phones, swipe up on the top of the word details to open them to nearly the full screen. Swipe down once for the normal height, and again, or in one long swipe, to close.
- The Greek New Testament shows where printed editions differ: a small letter follows the words, in the Original and Gloss views, and a tap on it opens what Westcott-Hort, Tregelles, Nestle-Aland, the Byzantine text and others print there, from the apparatus of the SBL Greek New Testament (CC BY 4.0). Settings › Variant notes has Off, Main (the default: where Westcott-Hort, Tregelles or Nestle-Aland has another reading, 1,999 notes) and All (6,934).
- The word details have a link that opens the word's sentence as a diagram in Scripture Diagrammer, for Greek, Hebrew and the Septuagint.
- The word details of a pronoun in the Greek New Testament say whom or what it refers to, with the verse where that word stands: αὐτῷ in Matthew 19:3 refers to Ἰησοῦς "Jesus" in 19:1. This covers αὐτός, ἐγώ, σύ, οὗτος, ὅς and the like, and possessives such as ἐμός, wherever the source (MACULA) links them; the links are its editors' reading. Books are read again from their stored files.
- An ⓘ button beside the search opens a guide to the highlight colors: what each one means, with an example from Ephesians 1:13, and how to find the main verb in Greek.
- In the Greek New Testament and the Septuagint, tapping a word marks the finite verbs in the other clauses of its sentence in orange, so that the main verb is easier to find. Participles have an orange underline, infinitives a dashed one. Adverbials, which were orange, are now pink-purple in every text.
- In the Hebrew and Aramaic Old Testament, each English gloss stands at the part of the word it translates. The source divides the English over the parts from left to right, so that the meaning often stood at an ending: in Daniel 2:23 the word for "fathers" had only "of" and its ending "my fathers"; now they have "of fathers" and "my". This corrects 990 Aramaic words (one in five of all nouns, verbs and adjectives there showed only "of", "the" or the like) and 14,008 Hebrew ones ("he | put.him" is now "he put | him", "the.burnt | offering" is "the | burnt offering"). Only the place of the English words changes. Words that an idiom leaves out have their literal sense in brackets: לִפְנֵי is "before (face)". Saved chapters are read again; no new download is needed if the book is still stored.
- Strong's numbers of Aramaic entries end in (A), as in H2(A), wherever they are shown. The search finds them by `H2`, `2`, `H2(A)` and `H2A`. Numbers in the word details no longer start with zeros (H2, not H0002).
- The article, prefixes and endings of Hebrew and Aramaic words no longer count as uses of a dictionary word. The source gives them numbers of its own, such as 0001b for the Aramaic article, which the app took for H1 אָב "father": that word now shows 1,210 uses, not 2,072. 27 more counts are corrected (H1886 "Dothan" 3, not 29,483; H3820 "heart" 600, not 615), with the searches, word windows and word families that use them. In the word details these parts say "No entry of its own" in place of a link.
- Numbers with a letter that belong to a real word, such as H2416c חַיָּה "animal", open their dictionary entry from the word details; until now the dictionary found nothing. A search for H2416 finds the words numbered 2416c as well.
- The window of an Aramaic word says so before its meaning: "(OT) - Aramaic - night" for H3916(A) לֵילְיָא.
- 99 Aramaic dictionary entries have a meaning from this app, where Strong's had none or a misleading one (H3916 לֵילְיָא "night", not "Lael an Israelite"). Their windows name GNT Reader as the source.
- On a phone, swiping the word details away keeps the word and its sentence highlighted. Tapping the same word again turns the highlighting off.
- 376 sentences of the Greek Old Testament have corrected syntax tags and diagrams, most of them in Genesis, 2 Maccabees, Wisdom and the Old Greek Daniel: a participle that shared a clause with another verb now has its own, with its objects and adverbs (Genesis 43:28 κύψαντες | προσεκύνησαν). Some word glosses follow, such as "he will spare" in Proverbs 16:17. Each of the 497 suspect participles was judged in its sentence; 94 stay as they were (`docs/review/lxx-participle-tags.tsv`).
- A notice tells when saved books are from an older version of the app and downloads just those again; until now they were read again only when opened. It is also in Settings, under Offline reading.
- The word details give the order of the clause in a row of its own, with the word's own part in bold: "Verb · Object" stood next to what the word does, so that a participle such as ἀκούσαντες (Ephesians 1:13) seemed to be called an object.
- The Hebrew Old Testament and the Septuagint show the sentence of a tapped word as well. In Hebrew that is the verse, as its source goes by verses, and clauses with the same subject are stronger. In the Septuagint a sentence can run over verses; its data does not link verbs to their subjects, so the subject is given only where it stands in the clause, and only a repeated noun marks clauses as having the same one.
- In the Greek New Testament, tapping a word shows its whole sentence, across verses, with brackets around each clause. The tapped clause keeps its colours by grammatical role; the others are yellow, stronger where they have the same subject. In Hebrews 1:1–4 this sets the clauses about God apart from those about the Son. The subject is coloured also where it stands in another clause (ὑμεῖς for ἀκούσαντες in Ephesians 1:13), and the word details name it and give the range of a sentence longer than a verse.
- Transliterations in every word search: `hesed`, `chesed` or `khesed` finds חֶסֶד, `psyche` or `psuche` ψυχή. Search by word asks "Did you mean…" with the closest words, unless the text is an English meaning.
- "Word families" in Search by word: finds a word and the words of its family together, with the other fields and the scope as set.
- Word families: tick the box above any word list to see it by family, the words of one root that are close in meaning, Greek and Hebrew (with Aramaic). A family lists its words with their counts; each opens its own window, and the ticked ones can be searched together. The search finds a family by any of its words, with or without accents, in Latin letters, by Strong's number or in English.
- A word's window opened from "By lexeme" closes when its search starts.
- The same window now opens from every word list: the Strong's lexicon (Greek and Hebrew) and "By lexeme" in the search, which used to start a search at once. Hebrew words list their uses by book too. An English gloss that stands for several words asks which one.
- In the LXX + NT dictionary, a word's window has one definition in place of a separate one for each corpus, and lists the Old Testament (LXX) and the New Testament the same way: each book with its count, then up to three examples. Each testament can be folded away. Counts for each New Testament book are new.
- 48 words that mean something else in the older Greek Old Testament have two definitions, (LXX) and (NT): δύναμις is "army, force; power" in the one and "power; miracle" in the other. The list was written by a model and checked against a sample of the verses.
- Where a book has more than the verses shown, "All" opens the search filled in with the word and lists every use in that book; a tap on the testament's title does the same for the testament, and first offers to download the books if some are missing, with the size. These searches find exactly the uses that the dictionary counts and have no limit of 300 results.
- In the English Bible (BSB), pronouns for God are in lowercase unless they start a sentence: "may your blessing be on your people" (Psalm 3:8). "I", names and titles keep their capitals, and LORD is set in small capitals, drawn as thick as the text around them. The word glosses under the Greek New Testament follow the same rule.
- English glosses of Greek and Hebrew words are in the sans-serif face, to set them apart from the original text. Hebrew is now in Noto Serif Hebrew on every device, a little heavier than regular for small screens; until now it depended on the fonts installed.
- Settings has a Sources sheet with the origin and licence of each text, and what this app changes in it.

- The machine-translated books (Tobit in the Sinaiticus text, Odes, Psalms of Solomon, and the Old Greek Susanna, Daniel and Bel) were proofread against the Greek: 267 verses are corrected, in the wording or in the links between words.
- Nine verses of the Greek Old Testament now point to the right English verses, for example Exodus 25:34-35, Joshua 6:4 and 1 Kingdoms 20:38.

- In Swete's 3 Kingdoms 2, four verse letters misread in the scan are corrected: 35I is now 35i, the second 35i is 35l, 46n is 46h and 46j is 46k; the Greek does not change.

- 345 more sentences of the Greek Old Testament, over a third of them in 1 and 2 Kingdoms, have corrected syntax tags and diagrams, reviewed by a model.

- Doubtful cases in the Greek Old Testament are decided by a model where one reading is clearly better: the grammar of 21 words (for example Daniel 4:16 ἀπενεώθη, "was struck dumb") and the syntax tags of 13 sentences in 1 Chronicles, 1 Esdras and 2 and 3 Maccabees. The other doubtful cases stay as they were.

- The links from the Greek Old Testament to English verses are corrected for 51 verses; 22 of these Greek verses cover two or more English verses and now show all of them.

- Accents and breathings are repaired in 23 words of Swete's Greek Old Testament, such as μισοῦντάς, Σαοὺλ, Ἔτους and Ὑπολαβὼν; no letters change.

- Six suspect words in Swete's Greek Old Testament are corrected to the best guess: Judges 3:31 ἄνδρας, Judges 9:33 ἂν εὕρῃ, 3 Kingdoms 5:9 θέλημά μου, 3 Kingdoms 12:24l Ἵνα and ἄρτους, and Ezekiel 16:30 πόρνης. These are conjectures approved by the user, not readings confirmed by a second transcription.

- 183 sentences of the Greek Old Testament, mostly in 1 and 2 Chronicles, 1 and 2 Esdras and 2 and 3 Maccabees, have corrected syntax tags and diagrams, reviewed by a model. In a further 154 sentences, mostly in Deuteronomy, Numbers and Joshua, an article before a participle now has the role of its phrase ("the one who…" as subject or object) and no longer counts as part of the verb; 24 doubtful articles are left as they were.

- Eight scan errors in Swete's Greek Old Testament are repaired after checking Wong's transcription: Genesis 38:1, Exodus 6:28 and 27:20, 2 Esdras 17:35, Esther 8:22a, 4 Maccabees 16:11, Susanna 1:5 and Daniel (Old Greek) 11:2, with their grammar and syntax. In the English of 1 Maccabees 9:12 one word link is corrected.

- 275 doubtful parsings in the Greek Old Testament are replaced by readings made from their verses by a model, and lemmas that were printed without accents (232 words) now have them. In the dictionary, ten more pairs of name spellings are one row.

- `lxx-verse-map.json` gives the English (BSB) verse for each verse of Swete's Greek Old Testament, for ScriptureDiagrammer. It is made by script and checked by sample; a Greek verse that covers two English ones may name only one.

- 545 words of the Greek Old Testament that had no grammar entry now have a dictionary form and parsing, read from their verses by a model. In the dictionary, 21 pairs of spellings of one LXX name are one row, and letter numerals (`η᾽`, 8) are no longer filed with the word their letter spells (`ἤ`).

- 783 more verses of the Greek Old Testament are set as poetry, mostly in Isaiah, Jeremiah, Ezekiel and the smaller Prophets, where the BSB sets poetry and Swete prints prose. The line cuts are automatic.

- The Swete syntax trees are also published as one compact file per book (`lxx-trees/`, 14.5 MB), with glosses and Strong's numbers, for ScriptureDiagrammer. They replace the 95 MB of trial files in `lxx-lowfat/`, which are removed.

- Greek Psalms: the title of a psalm is set apart from its first line, also where Swete counts it as a verse or prints both in one verse, and 121 stanza gaps are shown, after a διάψαλμα or where the World English Bible leaves one.

- 2 and 4 Maccabees have the word-by-word Gloss view in English, so every World English Bible book now has it. At ten places the English moves to the verse where its Greek stands (for example 2 Maccabees 1:20-21). The links are automatic.

- In the English BSB, a footnote or a quotation mark inside a poetry line no longer cuts the line in two (Matthew 4:4, Luke 1:78). A phrase that runs over a whole line leaves no empty line in Gloss mode. Offline after an update, BSB chapters saved by an older version are still shown.


- The World English Bible books retain the publisher’s poetry lines, indents and stanza gaps in both English views.

- English BSB chapters keep their poetry lines, indentation, stanza breaks and psalm titles in Original and Gloss views. Previously saved chapters are parsed again.

- In 1 Maccabees and Sirach, English phrases now follow their Greek across 14 verse and chapter boundaries. Sirach 7:16–17 links “Remember” and “Humble” to their own verbs. The English wording is unchanged.

- In the English Psalms, Psalm 151, Odes and Psalms of Solomon each verse starts on a new line, as they already did in Hebrew and Greek.
- Greek Jeremiah has a note where verse numbers are missing: the Hebrew version of Jeremiah is longer than the Greek. At 23:30-31 the note says that Swete's main manuscript lacks the verses and other Greek manuscripts have them.
- 36 verses of the Greek Old Testament lose stray marks of the scan (`/ὠσὶν`, `*Ὢξ`, `αὐτῷ£√`, bullets for raised dots, invisible control characters). No letter changed. In 2 Kingdoms 17:18 two words that ran together are apart.
- Greek text is set in lines and paragraphs. Psalms, Proverbs, Job, Song of Songs, Lamentations, Wisdom, Sirach, Psalms of Solomon, Odes and the songs inside other books follow the lines of Swete's printed text; Baruch 3:9-5:9 and the poetry of the Prophets, which Swete prints as prose, are cut into lines at punctuation; prose and the New Testament open paragraphs where the World English Bible does.
- The word-by-word Gloss view in English now also covers 1 Esdras, Esther (Greek), Judith, 1 and 3 Maccabees, Psalm 151, Sirach, Baruch, the Letter of Jeremiah, Susanna, Daniel and Bel (Theodotion).
- Wisdom of Solomon and Tobit have the word-by-word Gloss view in English: tap a phrase to open its Greek word. The links are automatic. The Letter of Jeremiah's English now breaks at the same verses as the Greek, and no verse is empty.
- English books open at their first verse in Gloss mode. They could open further down when another English book had been open before.
- English for the books only the Greek Old Testament has, listed as "Greek only books" between the testaments: the World English Bible Updated for 16 of them, and a machine translation with a floating warning for Tobit (Sinaiticus), Odes, Psalms of Solomon and the Old Greek of Daniel, Susanna and Bel.
  Greek and English switch at the same chapter. The machine translations have the word-by-word Gloss view; the other books show plain English there for now.
- Daniel and Bel in Theodotion's version are complete: Daniel 12:5–13 and Bel 37–42 were missing from the digital edition and are read from the printed page.
- Psalm 119 (Greek 118) shows the Hebrew letter of each eight-verse section, such as "ב - Beth", in Hebrew, Greek and English.
- Reading on no longer makes the page jump: a chapter is added or dropped above the text only when no finger or momentum is scrolling it. Reported on Hebrew Psalm 119. Swipes were checked in Chrome; Safari on iOS was not available to test.
- Hebrew words that the LXX writes in Greek letters have a meaning and link to their Hebrew Strong's entry, and back: `ἁβαρκηνείν` (Judges 8:7) is H1303, "brier". 112 words; 86 of them had only a transliteration. Peoples left in Greek form read as in English ("Jewish", "Sidonian"). Read by a model in the verse; no person has checked them.
- The dictionary joins 16 more names that Greek spells in two ways: `Σαδούχ` and `Σαδδούκ` are Zadok (`Σαδώκ`), `Βαιθλέεμ` is `Βηθλέεμ`, `Ἰωσαφάθ` is `Ἰωσαφάτ`. The entry still lists each spelling with its places.
- An LXX word that shares its dictionary entry with an NT word no longer says "NT identity unresolved".
- The dictionary joins 125 more rows: spellings that differ only in a capital (`σαβαώθ`, `Σαβαώθ`), in ει and ι (`Σειών`, `Σιών`) or in a doubled letter, and LXX words that stood apart from a word with several Strong's numbers (`ἅγιος`). Two Strong's numbers are still two rows.
- 186 LXX words have a corrected parsing or dictionary form: `ὄψει` as the noun "appearance", `ὄφελον` as "would that", names that were parsed as verbs, frankincense listed as Lebanon, Rome listed as "strength". Six sentences have corrected syntax tags. Corrected by a model in context; no person has checked them.
- The book picker has an English tab with both testaments, and opens on it when you are reading English, so choosing a book no longer switches you to Greek or Hebrew.
- The LXX + NT dictionary shows each word once, with its Strong's number, where it occurs and a short meaning: "G3056 λόγος (Both) - word". It listed a word once per part of speech, corpus and spelling (17,415 rows, now 15,950). Two Strong's numbers are always two rows. A box leaves out proper nouns. The meanings come from STEPBible's TBESG and Open LXX; 447 were written by a model for words that had none, and also appear in the reader.
- Tapping a dictionary word opens it in its own scrolling window with a fixed Close button, so the list does not move.
- The dictionary lists load and unload in chunks. LXX + NT opened in about 15 s on a slowed-down test browser and now takes about half a second.
- 148 more LXX sentences have corrected syntax tags, where a preposition or article and its noun disagreed. Read by a model, every change read by a second one; no person has checked them.
- 219 verse breaks in 34 LXX books stand where Swete prints them; Wisdom 15-19 is no longer numbered 16-20. No word was added, lost or moved; three scan errors were corrected.
- LXX Ecclesiastes has the verse numbers Swete prints. 7:30, 8:2 and 8:17 stood twice and 8:1, 8:3 and 9:2 were missing; five other verse breaks moved too. No word changed, and 67 words that had no grammar data or syntax now have both.
- 287 more LXX sentences in 28 books have corrected syntax tags: "there is" is a verb, and the predicate of a sentence without a verb is marked as one. Read by a model, not by a person.
- 2,287 LXX names that had no parsing now have an accented dictionary form and a parsing, mostly "indeclinable". Two model runs had to agree on each; no person has checked them. The LXX + NT lexicon has 325 more entries.
- Malachi 4 can be read in English, and English Joel ends at chapter 3. The app used the Hebrew chapter counts for every edition.
- On a phone, every panel can be pulled down by its whole top strip, not just the handle: the headings and the row of buttons count too, and the handle is larger. Buttons there still tap normally. The word panel's heading and Close button stay in place while the rows scroll.
- Tapping a phrase in the BSB's Gloss mode opens the word panel for the Greek or Hebrew word below it. Where a phrase has several words, tap the one you want. In a sample, 99.5% of Greek and 99.96% of Hebrew words were found; the rest, mostly words missing from the reader's edition, show "Word details not available".
- The search sheet has an "Open dictionary" button above the first field.
- The Greek and Hebrew lexeme lists are installed with the app (about 1.4 MB more to download), so they open without waiting, also offline (ADR-0001 amendment).
- 382 more LXX sentences in 38 other books have corrected syntax tags, found the same way as the 253 below; the changes were read in full in most books and sampled in the rest.
- The combined Greek lexicon counts the corrected LXX text and its new grammar data: about 19,000 more LXX occurrences and 555 more entries.
- The Strong's lookup has the Lexeme search's fixed alphabet rail for every list: Strong's Greek, Strong's Hebrew and LXX + NT. LXX + NT shows all its entries at once. The Occurrences link is now a » arrow, which leaves more room for the gloss.
- 253 LXX sentences in 1-2 Chronicles, 1 Esdras, Ezra-Nehemiah, 2 Maccabees and 3 Maccabees have corrected syntax tags, found by the automatic checks and read one by one by a model.
- The English (BSB) edition has the Original / Gloss switch. Gloss shows a reverse interlinear: each English phrase with its Greek or Hebrew word below, and a dash for words the BSB leaves untranslated. The alignment is Berean's own (public domain), about 200 KB per book, loaded when needed and kept for offline use.
- Switching between Original and Gloss keeps your place in every edition.
- 2,669 LXX words with a doubtful parsing were parsed again in context: 1,963 confirmed, 706 corrected (most had no parsing at all). Same method and same limits as the entry below.
- 2,060 more LXX words have grammar data, mostly names and unusual spellings that match the printed text. Two model runs parsed each form independently and had to agree; no person has checked them, so they show as provisional. No other word changed.
- The LXX text files hold the corrected text (v1.2.1): 19,839 corrections, 24 restored verses, 2 renumbered verses and the chapter openings are saved in `public/lxx/*.xml` instead of being applied on every load. No word, parsing or tag changed. The app is about 1.2 MB smaller, and it no longer falls back to the uncorrected scan on GitHub. `scripts/generate/lxx-scan-corrections.json` lists every difference from the scan.
- The book and chapter selector is a full-screen page with a fixed header and a Close button, instead of a bottom sheet (v1.2.1).
- The word panel heading shows a transliteration of the word as printed, e.g. "ἀπέθανεν — apethanen" (v1.2.1). Greek is generated in SBL style; Hebrew uses the source's own (ADR-0001 amendment).
- Fixed stale LXX chapters after syntax updates (FL-009). The reader checks each book’s files on upgrade and retains the previous chapter for offline use. Clear cache & reload now clears saved chapters too.

- LXX glosses follow each word's form (v1.2): "to the house", "he said", "they were writing", "after" or "with" by case. Rough and mechanical; the word panel still shows the dictionary gloss.
- LXX release v1.1 (2026-12-30): syntax for all 57 works, 601,565 words, after a QC pass. Tags are automated and provisional. [Status and leftovers](docs/restart.md).
  - Swete's alternate verse numbers and leftover chapter numerals are hidden in the reader.
  - Misread punctuation and lost words corrected in 31 books, Psalms included, and only the changed sentences retagged.
  - About 560 older tagging errors corrected; 708 more words have grammar data.
  - Lexeme search merges duplicate Greek entries under the Strong's entry, and English headwords ignore articles and inflected renderings.

### Added

- Complete Swete Jonah (48 verses), with Hebrew chapter switching, word parsing,
  dictionary glosses, and verified links into the Greek New Testament.

- Greek Old Testament reading preview for Genesis, Psalms, and Jeremiah in
  Swete’s Septuagint, with native references and Hebrew/Greek chapter switching.
- Tap-to-parse for matching Swete words, with a repeatable importer for later books
  and OpenScriptorium attribution and confidence in the word panel.
- Render Swete’s small-capital openings in normal mixed case.

### Changed

- Quick double-tap now toggles known words with vocabulary mode on in every
  reading view. Single touch taps wait 280 ms before opening syntax/details;
  mouse and keyboard activation remain immediate. Hold-to-select is preserved.
  Settings → Vocabulary → Quick marking chooses This form / Whole word for
  both double-tap and legacy hold-to-mark. Original view underlines known words.

- Press-and-hold selects text for copying by default, including existing
  installations. Settings → Press and hold → Mark / gloss restores the old
  hold-to-mark / reveal-gloss gestures. Normal taps still open word details
  and syntax highlighting; word-panel vocabulary controls remain available.
  Copying from Both view excludes interlinear glosses and verse numbers.
  The preference persists across reloads and backup export/import.

- Strong's display glosses modernized (105 entries across the Greek and Hebrew
  lexicons, `public/lexicon/`). Archaic pronouns and forms are gone (`thou/thee/
  thine` → `you/yours`, `ye are` → `you are`, `verily` → `truly`, `lo!` →
  `look!`, `hither/thither` → `here/there`, `betwixt` → `between`, `whilst` →
  `while`); Canadian spelling throughout (`colour`, `honour`, `labour`,
  `splendour`, `vigour`, `armour`, `neighbour`, `centre`, `plough`, …); and
  glosses whose meaning had drifted or were truncation artifacts were corrected
  (`the quick` → `living flesh`, `vile conversation` → `obscene speech`,
  `imagine` → `to suppose`, `holy Writ` → `Scripture`, and several `"hence"`
  stubs restored to their real sense, e.g. H505 → `a thousand`, H502 →
  `to learn`). Only the displayed `g` field changed; the searched KJV-rendering
  (`k`) field is untouched so English-term search still resolves KJV vocabulary.
  Verified: only `g` fields differ, no entries lost, JSON round-trips
  byte-stably, and the built app serves the new glosses with no console errors.

### Fixed

- Word-detail sheet (mobile) is capped at ~45% of the screen and scrolls
  internally, with a non-dimming, click-through backdrop so the reader (and its
  clause highlight) stays visible and scrollable underneath — a scroll no longer
  closes it. The grabber is pinned to the top of every sheet (sticky) so it
  never scrolls out of reach, and sheet scrolling no longer chains into the
  reader behind a blocking panel (`overscroll-behavior: contain`). Verified with
  real-browser drags and scrolls.

- Bottom-sheet swipe-to-dismiss actually works now (Settings and the others):
  `useSheetDrag` binds its move/up listeners synchronously on the captured
  grabber instead of via an effect that raced the drag, and the grabber is now
  a tall full-width hit target (small visual pill) so it is easy to grab. A tiny
  twitch no longer counts as a dismiss flick. Verified with a real-browser drag;
  regression unit test added (`tests/sheet-drag.test.tsx`). Added a CLAUDE.md
  rule: interactive gestures must be verified in a real browser, not just unit
  tests.

### Added

- Vocabulary refinements: long-press a word (Gloss/Both mode) to toggle it
  known; a Settings option chooses whether long-press marks the whole lexeme or
  just this parse (long-press in Original mode still reveals the gloss). A
  "Known words" modal lists marked lexemes and forms alphabetically, each
  removable with an ✕. In Both mode a known word keeps its row slot (surface
  aligned with the glossed words) and a row only collapses when every word in
  it is known.

- Vocabulary mode (Settings toggle, default off): in Both mode, mark a word
  known from its detail panel — either the whole lexeme or just this parse —
  and its gloss drops away, so only the words still being learned keep a gloss.
  Known words persist (localStorage) with a Reset button in Settings.

- Syntax view (ADR-0001 amendment): the adapter now reads a light slice of the
  MACULA `<wg>` tree — each token's grammatical role and its innermost clause.
  Tapping a word tints its clause by role (subject/verb/object/complement/
  adverbial), colour-matched to a new Syntax section in the detail panel that
  shows the role + clause structure. Default-on Settings toggle. `DB_VERSION`
  bumped to 2 (cached chapters re-parse).
- Swipe-down-on-handle now dismisses every bottom sheet (Strong's, search,
  word detail — previously only the book picker).

- Phase 0: reconnaissance of reference repos, ADR-0001 day-one decisions,
  docs of record, R-learning skills library.
- Phase 1: Vite + React + TS PWA shell — GitHub Pages-safe relative base,
  hand-written service worker with hardened update flow (ADR-0001, FL-001),
  manifest + generated icons, Vitest/eslint/typecheck pipeline, PWA
  invariant tests.
- Phase 2: flat reading-domain model (ReadingToken/Verse/Chapter, Zod);
  MACULA Lowfat adapters for SBLGNT Greek and WLC Hebrew (word leaves only);
  bundled John 1 + Genesis 1 fixtures; Strong's compact lexicon; chapter
  loader with fixture→local→upstream fallback.
- Phase 3: reader UI — continuous verse flow with tappable tokens, Hebrew
  RTL, book/chapter picker, token detail panel (desktop side panel / mobile
  bottom sheet), Original/Gloss/Both display modes, iOS HIG styling
  (safe areas, 44pt targets, segmented controls, dark mode).
- Phase 4: morphology search (text/lemma/gloss/Strong's/POS + case, gender,
  number, person, tense, voice, mood; chapter or book scope; streaming with
  progress/cancel; click-through to verse) and Strong's lexicon search
  (number/lemma/transliteration/gloss/KJV, language filter, occurrence
  hand-off).
- Phase 5: continuous scroll with IntersectionObserver sentinels, scroll
  preservation on prepend (FL-004), adjacent-chapter prefetch, IndexedDB
  normalized-chapter cache; real-browser verification suite
  (docs/verification/browser-smoke.mjs).
- Branding: new app logo — an open book (Α … Ω) on a phone in brand crimson
  (#b90e31); vector `favicon.svg` is the single source, PNG icons rasterised
  from it (`scripts/generate-icons.mjs`, Chromium). Theme colour set to
  #b90e31 (manifest + meta + accent).
- Typography: self-hosted webfonts (offline-first, no CDN) — Gentium Book
  Plus for scripture (Greek), Source Sans 3 (Source Sans Pro) for UI;
  vendored woff2 subsets in `src/fonts/` under SIL OFL 1.1.
- Settings sheet (header ⚙️, replacing the Strong's book icon): light/dark/
  system theme override (`data-theme`), reading font-size control (CSS var
  `--reading-scale`, iOS-safe — not viewport zoom), one-tap download of the
  whole GNT+OT corpus for offline use, app update/cache utilities, and the
  Strong's lexicon entry point.
- Mandatory PWA update modal (`UpdateModal`) — a click-through "Update
  available" overlay wired to the hardened SW update flow.
- Reader: tap-hold a word to reveal its English gloss; windowed continuous
  scroll (keeps the visible chapter ±2, drops far chapters via scroll-anchor
  compensation).
- Search: whole-testament scope (all NT / all OT), streaming book-by-book.
- Detail panel: part-of-speech and morph-code values carry a dotted
  underline, help cursor, and explanatory tooltip.
- Book picker: swipe-down-on-grabber to dismiss the sheet (`useSheetDrag`);
  testament toggle reordered to Hebrew OT then Greek NT.
