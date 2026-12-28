import type { BookInfo } from './books';

export const LXX_REVISION = 'eb81494731fd632f582c4b94634127bdbd596b43';

export type LxxEditionSuffix = 'grc1' | 'grc2';
export type LxxWorkState = 'released' | 'staged' | 'pending' | 'blocked';
export type LxxBlockReason = 'parser' | 'source';

export interface LxxReaderConfig {
  bookNum: number;
  chapters: number;
  chapterLabels?: readonly string[];
  morphologyRevision?: number;
  textCorrections?: Readonly<Record<string, readonly [string, string]>>;
  openingTypography?: { source: string; display: string };
  /** Supply a title for a Greek book or edition without a shared Hebrew entry. */
  title?: Pick<BookInfo, 'name' | 'abbr'>;
}

export interface LxxManifestEntry {
  /** Stable work/witness identifier independent of reader book numbering. */
  id: string;
  /** First1KGreek CTS work number, or null when outside the pinned text group. */
  work: string | null;
  /** Pinned Swete TEI edition suffix, or null when no text file is pinned. */
  editionSuffix: LxxEditionSuffix | null;
  /** Full CTS URN for the pinned Swete edition, or null when missing. */
  ctsUrn: string | null;
  /** Exact TEI XML filename in First1KGreek, or null when missing. */
  filename: string | null;
  /** Path inside OpenGreekAndLatin/First1KGreek, or null when missing. */
  swetePath: string | null;
  /** Human-readable work or witness name. */
  name: string;
  /** Short abbreviation for reports and tables. */
  abbr: string;
  /** OpenScriptorium Rahlfs morphology seed stem, or null when unavailable. */
  annotations: string | null;
  /** Pipeline lifecycle state separate from the public book picker. */
  state: LxxWorkState;
  /** Distinguishes parser blockers from missing source transcriptions. */
  blockReason?: LxxBlockReason;
  /** Validation holdback works excluded from rule tuning in corpus comparisons. */
  holdback?: boolean;
  /** Verified eBible Brenton VPL book code, recorded only after verification. */
  brentonCode?: string;
  /** Concise provenance or structural note from the pinned inventory. */
  note: string;
  /** Public reader configuration, present for released works. */
  reader?: LxxReaderConfig;
}

export function lxxSweteFilename(work: string, suffix: LxxEditionSuffix = 'grc1'): string {
  return `tlg0527.tlg${work}.1st1K-${suffix}.xml`;
}

export function lxxSweteRepoPath(work: string, suffix: LxxEditionSuffix = 'grc1'): string {
  return `data/tlg0527/tlg${work}/${lxxSweteFilename(work, suffix)}`;
}

export function lxxSweteRawUrl(
  work: string,
  suffix: LxxEditionSuffix = 'grc1',
  revision: string = LXX_REVISION,
): string {
  return `https://raw.githubusercontent.com/OpenGreekAndLatin/First1KGreek/${revision}/${lxxSweteRepoPath(work, suffix)}`;
}

interface ManifestSeed {
  id?: string;
  work: string | null;
  editionSuffix?: LxxEditionSuffix | null;
  name: string;
  abbr: string;
  annotations: string | null;
  state: LxxWorkState;
  blockReason?: LxxBlockReason;
  holdback?: boolean;
  brentonCode?: string;
  note: string;
  reader?: LxxReaderConfig;
}

function entry(seed: ManifestSeed): LxxManifestEntry {
  const editionSuffix = seed.work === null ? null : (seed.editionSuffix === undefined ? 'grc1' : seed.editionSuffix);
  const hasFile = seed.work !== null && editionSuffix !== null;
  return {
    id: seed.id ?? `swete:${seed.work}`,
    work: seed.work,
    editionSuffix,
    ctsUrn: hasFile ? `urn:cts:greekLit:tlg0527.tlg${seed.work}.1st1K-${editionSuffix}` : null,
    filename: hasFile ? lxxSweteFilename(seed.work!, editionSuffix!) : null,
    swetePath: hasFile ? lxxSweteRepoPath(seed.work!, editionSuffix!) : null,
    name: seed.name,
    abbr: seed.abbr,
    annotations: seed.annotations,
    state: seed.state,
    ...(seed.blockReason ? { blockReason: seed.blockReason } : {}),
    ...(seed.holdback ? { holdback: true } : {}),
    ...(seed.brentonCode ? { brentonCode: seed.brentonCode } : {}),
    note: seed.note,
    ...(seed.reader ? { reader: seed.reader } : {}),
  };
}

/**
 * Complete 59-entry Swete Septuagint build manifest reconciled with the pinned
 * work inventory in docs/verification/lxx-expansion.md.
 *
 * Separate from the public reader picker (LXX_WORKS / LXX_BOOKS): every work
 * and witness is registered here so corpus-wide runs report all 59 entries,
 * including parser-blocked and source-blocked works.
 */
export const LXX_MANIFEST: readonly LxxManifestEntry[] = [
  entry({
    work: '001', name: 'Genesis', abbr: 'Gen', annotations: 'genesis',
    state: 'released', brentonCode: 'GEN',
    note: 'Released pilot with reviewed corrections.',
    reader: {
      bookNum: 1, chapters: 50,
      openingTypography: { source: 'ΕΝ ΑΡΧΗ', display: 'Ἐν ἀρχῇ' },
      // Restore the printed spellings, breathing and brackets verified in Swete I, pp. 2–3.
      textCorrections: {
        '1:10': ['συστέματα', 'συστήματα'],
        '1:20': ['στερέωμ[α του]', 'στερέωμ[α τοῦ]'],
        '1:22': ['ἐπὶ τῆς γῆς.', 'ἐπὶ τῆς [γῆς.'],
        '1:23': ['εγ[ένετο', 'ἐγ[ένετο'],
        '2:1': ['συνετε]λέσθησαν ὁ', 'συνετε]λέσθησαν [ὁ'],
        // Verified in printed Swete I, pp. 20 and 26.
        '12:14': ['Μrπτον', 'Αἴγυπτον'],
        '12:15': ['αm̓ὴν', 'αὐτὴν'],
        '12:16': ["δι' αm̓ήν", 'διʼ αὐτήν'],
        '17:15': ['αm̓ῆς', 'αὐτῆς'],
        '17:17': ['λέγων.Εἰ', 'λέγων Εἰ'],
        '17:19': ['σ,ήσω', 'στήσω'],
        '17:20': ['πεπὶ δὲ ’lσμαὴλ', 'περὶ δὲ Ἰσμαὴλ'],
      },
    },
  }),
  entry({ work: '002', name: 'Exodus', abbr: 'Exod', annotations: 'exodus', state: 'pending', note: 'Review before release.' }),
  entry({ work: '003', name: 'Leviticus', abbr: 'Lev', annotations: 'leviticus', state: 'pending', note: 'Review before release.' }),
  entry({ work: '004', name: 'Numbers', abbr: 'Num', annotations: 'numbers', state: 'pending', note: 'Review before release.' }),
  entry({ work: '005', name: 'Deuteronomy', abbr: 'Deut', annotations: 'deuteronomy', state: 'pending', note: 'Review before release.' }),
  entry({
    work: '006', name: 'Joshua', abbr: 'Josh', annotations: 'joshua-vaticanus-b', state: 'pending',
    note: 'CTS metadata names Vaticanus and Alexandrinus. Audit manuscript-specific alignment before release.',
  }),
  entry({
    work: '008', name: 'Judges (Alexandrinus)', abbr: 'Jdg-A', annotations: 'judges', state: 'pending',
    note: 'Alexandrinus only in this pin. Compare witness-specific morphology and acquire the Vaticanus text separately.',
  }),
  entry({
    work: '010', name: 'Ruth', abbr: 'Ruth', annotations: 'ruth', state: 'pending', holdback: true,
    note: 'Validation holdback (narrative). Review before release.',
  }),
  entry({ work: '011', name: '1 Kingdoms', abbr: '1Kgd', annotations: '1-samuel', state: 'pending', note: 'Review before release.' }),
  entry({ work: '012', name: '2 Kingdoms', abbr: '2Kgd', annotations: '2-samuel', state: 'pending', note: 'Review before release.' }),
  entry({ work: '013', name: '3 Kingdoms', abbr: '3Kgd', annotations: '1-kings', state: 'pending', note: 'Review before release.' }),
  entry({ work: '014', name: '4 Kingdoms', abbr: '4Kgd', annotations: '2-kings', state: 'pending', note: 'Review before release.' }),
  entry({
    work: '015', name: '1 Chronicles', abbr: '1Chr', annotations: '1-chronicles', state: 'pending',
    note: 'Low automatic coverage. Review divergence and versification before release.',
  }),
  entry({ work: '016', name: '2 Chronicles', abbr: '2Chr', annotations: '2-chronicles', state: 'pending', note: 'Review before release.' }),
  entry({
    work: '017', name: '1 Esdras', abbr: '1Esd', annotations: '1-esdras', state: 'pending',
    note: 'Separate work from 2 Esdras. No WLC counterpart.',
  }),
  entry({
    work: '018', name: '2 Esdras', abbr: '2Esd', annotations: '2-esdras', state: 'pending',
    note: 'Single Swete work. Map openings separately to Ezra and Nehemiah if offering Hebrew switching.',
  }),
  entry({
    work: '019', name: 'Esther', abbr: 'Esth', annotations: 'esther-greek', state: 'pending',
    note: 'Keep the prologue and Greek additions in their native order. Chapter numbers differ from reader indices.',
  }),
  entry({
    work: '020', name: 'Judith', abbr: 'Jdt', annotations: 'judith', state: 'pending', holdback: true,
    note: 'Validation holdback (Greek-only). Review before release.',
  }),
  entry({
    work: '021', name: 'Tobit', abbr: 'Tob', annotations: 'tobit', state: 'pending',
    note: 'Check the Vaticanus/Alexandrinus rendition against the separate Sinaiticus text and analyses.',
  }),
  entry({ work: '023', name: '1 Maccabees', abbr: '1Macc', annotations: '1-maccabees', state: 'pending', note: 'Review before release.' }),
  entry({ work: '024', name: '2 Maccabees', abbr: '2Macc', annotations: '2-maccabees', state: 'pending', note: 'Review before release.' }),
  entry({ work: '025', name: '3 Maccabees', abbr: '3Macc', annotations: '3-maccabees', state: 'pending', note: 'Review before release.' }),
  entry({ work: '026', name: '4 Maccabees', abbr: '4Macc', annotations: '4-maccabees', state: 'pending', note: 'Review before release.' }),
  entry({
    work: '027', name: 'Psalms', abbr: 'Ps', annotations: 'psalms-lxx',
    state: 'released', brentonCode: 'PSA',
    note: 'Released pilot. Direct reader verses exclude five nested TEI verse elements in the Psalm 3 headings. Preserve Psalm 151.',
    reader: {
      bookNum: 19, chapters: 151,
      openingTypography: { source: 'ΜΑΚAPΙΟΣ', display: 'Μακάριος' },
    },
  }),
  entry({
    work: '028', name: 'Odes', abbr: 'Odes', annotations: 'odes',
    state: 'blocked', blockReason: 'parser',
    note: 'Odes IVa and IVb and the division at Ode XIV require structural handling.',
  }),
  entry({ work: '029', name: 'Proverbs', abbr: 'Prov', annotations: 'proverbs', state: 'pending', note: 'Review before release.' }),
  entry({
    work: '030', editionSuffix: null, name: 'Ecclesiastes', abbr: 'Eccl', annotations: 'ecclesiastes',
    state: 'blocked', blockReason: 'source',
    note: 'CTS metadata only. A pinned Swete transcription must be acquired.',
  }),
  entry({ work: '031', name: 'Song of Songs', abbr: 'Song', annotations: 'song-of-solomon', state: 'pending', note: 'Review before release.' }),
  entry({ work: '032', name: 'Job', abbr: 'Job', annotations: 'job-lxx', state: 'pending', note: 'Review before release.' }),
  entry({
    work: '033', name: 'Wisdom of Solomon', abbr: 'Wis', annotations: 'wisdom', state: 'pending',
    note: 'Pinned TEI chapter labels jump from 14 to 16 and end at 20. Verify against the print edition before mapping.',
  }),
  entry({
    work: '034', editionSuffix: 'grc2', name: 'Sirach', abbr: 'Sir', annotations: 'sirach', state: 'pending',
    note: 'Swete is grc2. The grc1 file is Hart’s Codex 248 transcription.',
  }),
  entry({
    work: '035', name: 'Psalms of Solomon', abbr: 'PsSol', annotations: 'psalms-of-solomon', state: 'pending',
    note: 'Low automatic coverage. Review verse segmentation and source differences.',
  }),
  entry({
    work: '036', name: 'Hosea', abbr: 'Hos', annotations: 'hosea', state: 'pending',
    note: 'Native chapter identity before adding any Hebrew counterpart map.',
  }),
  entry({ work: '037', name: 'Amos', abbr: 'Amos', annotations: 'amos', state: 'pending', note: 'Review before release.' }),
  entry({ work: '038', name: 'Micah', abbr: 'Mic', annotations: 'micah', state: 'pending', note: 'Review before release.' }),
  entry({
    work: '039', name: 'Joel', abbr: 'Joel', annotations: 'joel', state: 'pending',
    note: 'Preserve the three Swete chapter labels. Review the Hebrew chapter boundaries separately.',
  }),
  entry({ work: '040', name: 'Obadiah', abbr: 'Obad', annotations: 'obadiah', state: 'pending', note: 'Review before release.' }),
  entry({
    work: '041', name: 'Jonah', abbr: 'Jon', annotations: 'jonah',
    state: 'released', brentonCode: 'JON',
    note: 'Released with reviewed morphology, glosses, and WLC chapter switching.',
    reader: {
      bookNum: 32, chapters: 4, morphologyRevision: 3,
      openingTypography: { source: 'ΚΑΙ', display: 'Καὶ' },
      // First1KGreek transcription slips verified against Swete III, pp. 48, 50, 52.
      textCorrections: {
        '1:7': ['εἶπευ ἕκαστος', 'εἶπεν ἕκαστος'],
        '2:5': ['τὸν λαὸν τὸν ἅγιόν', 'τὸν ναὸν τὸν ἅγιόν'],
        '4:5': ['ἐν σκιῷ', 'ἐν σκιᾷ'],
      },
    },
  }),
  entry({
    work: '042', name: 'Nahum', abbr: 'Nah', annotations: 'nahum',
    state: 'released', brentonCode: 'NAM',
    note: 'Released with reviewed morphology, glosses, and anchored WLC switching.',
    reader: {
      bookNum: 34, chapters: 3,
      openingTypography: { source: 'ΑΗΜΜA', display: 'Λῆμμα' },
      // First1KGreek transcription slips verified against Swete III, pp. 53–56.
      textCorrections: {
        '1:6': ['προσώπου ἀργῆς', 'προσώπου ὀργῆς'],
        '1:15': ['δοὺ ἐπὶ', 'ἰδοὺ ἐπὶ'],
        '2:7': ['διέπεσεθ', 'διέπεσεν'],
        '2:9': ['οὐκ ἣν', 'οὐκ ἦν'],
        '2:11': ['ἐκβραγμὸς καὶ καρδίας θραυσμός, καὶ ὑπόλυσις γονάτων καὶ ὠδῖυες',
          'ἐκβρασμὸς καὶ καρδίας θραυσμός, καὶ ὑπόλυσις γονάτων καὶ ὠδῖνες'],
        '3:1': ['ψηλαφηθῇσεται', 'ψηλαφηθήσεται'],
        '3:8': ['ἅρμόσοι', 'ἅρμοσαι'],
        '3:9': ['Aἵγυπτος', 'Αἴγυπτος'],
        '3:11': ['ὑπερεαωραμένη', 'ὑπερεωραμένη'],
        '3:12': ['ὐχυρώματά σου συκαῖ σκοποὺς ἔχουσαι· ἐὰν σαλευθῶσιν, πεσοῦνται εἰς στόμα ἕσθοντος',
          'ὀχυρώματά σου συκαῖ σκοποὺς ἔχουσαι· ἐὰν σαλευθῶσιν, πεσοῦνται εἰς στόμα ἔσθοντος'],
      },
    },
  }),
  entry({
    work: '043', name: 'Habakkuk', abbr: 'Hab', annotations: 'habakkuk',
    state: 'released', brentonCode: 'HAB',
    note: 'Released with reviewed morphology, glosses, and WLC chapter switching.',
    reader: {
      bookNum: 35, chapters: 3,
      openingTypography: { source: 'Τ0', display: 'Τὸ' },
      // Running-text transcription slips checked against Swete III, pp. 58–63.
      textCorrections: {
        '1:3': ['ταλαιπαωρίαν καὶ ἀσέβειαυ', 'ταλαιπωρίαν καὶ ἀσέβειαν'],
        '1:5': ['ἀφανίσθητε·διότιδιότι', 'ἀφανίσθητε· διότι'],
        '1:13': ['ἐπὶ καταφρονοῦντα', 'ἐπὶ καταφρονοῦντας'],
        '1:17': ['ἀποκτενειν', 'ἀποκτέννειν'],
        '2:5': ['δὲ κατοιόμενος καταφρονητής· οὐδέν μὴ περάνῃ· ὃς ἐπλάτυνεν καθὼς ᾅης',
          'ὁ δὲ κατοιόμενος καταφρονητής· οὐδὲν μὴ περάνῃ· ὃς ἐπλάτυνεν καθὼς ᾅδης'],
        '2:15': ['ἀνατροπῇ θολερῷ', 'ἀνατροπῇ θολερᾷ'],
        '3:6': ['αὐτοῦ ⁶ἔστη', 'αὐτοῦ ἔστη'],
        '3:11': ['ἐπήρθη ¹¹ὁ', 'ἐπήρθη ὁ'],
      },
    },
  }),
  entry({
    work: '044', name: 'Zephaniah', abbr: 'Zeph', annotations: 'zephaniah',
    state: 'released', brentonCode: 'ZEP',
    note: 'Released with complete morphology and glosses and anchored WLC switching.',
    reader: {
      bookNum: 36, chapters: 3,
      openingTypography: { source: 'ΑΟΓΟΣ', display: 'Λόγος' },
      // Running text and alternate verse numbers checked against Swete III, pp. 64–69.
      textCorrections: {
        '3:1': ['Aὕτη ἡ πόλις ἡ φαυλίστρια, ἡ κατοικοῦσα ἐπ᾿ ἐλπίδι, ἡ λέγουσα ἐν καρδίᾳ αὐτῆς Ἐγὼ εἰμι, καὶ οὐκ ἔστιν μετʼ ἐμὲ ἔτι. πῶς ἐγενήθη εἰς ἀφανισμόν, νομὴ θηρίων· πᾶς ὁ διαπορευόμενος (1)',
          'Αὕτη ἡ πόλις ἡ φαυλίστρια, ἡ κατοικοῦσα ἐπ᾿ ἐλπίδι, ἡ λέγουσα ἐν καρδίᾳ αὐτῆς Ἐγὼ εἰμι, καὶ οὐκ ἔστιν μετʼ ἐμὲ ἔτι. πῶς ἐγενήθη εἰς ἀφανισμόν, νομὴ θηρίων· πᾶς ὁ διαπορευόμενος'],
        '3:2': ['ἐπιφανὴς (2) καὶ ἀπολελυτρωμένη πόλις, ἡ περιστερά· (2)οὐκ',
          'ἐπιφανὴς καὶ ἀπολελυτρωμένη πόλις, ἡ περιστερά· οὐκ'],
        '3:11': ['ὃτι τότε', 'ὅτι τότε'],
        '3:12': ['Κυρίου ¹³οἱ', 'Κυρίου οἱ'],
        '3:14': ['Καῖρε', 'Χαῖρε'],
      },
    },
  }),
  entry({
    work: '045', name: 'Haggai', abbr: 'Hag', annotations: 'haggai', state: 'pending', holdback: true,
    note: 'Validation holdback (short prophetic). Check the two unaligned verses and chapter boundaries against WLC.',
  }),
  entry({ work: '046', name: 'Zechariah', abbr: 'Zech', annotations: 'zechariah', state: 'pending', note: 'Review before release.' }),
  entry({ work: '047', name: 'Malachi', abbr: 'Mal', annotations: 'malachi', state: 'pending', note: 'Review before release.' }),
  entry({
    work: '048', name: 'Isaiah', abbr: 'Isa', annotations: 'isaiah',
    state: 'blocked', blockReason: 'parser',
    note: 'At 32:1 the TEI has a preceding verse division labeled head. Handle it as a heading. The grc2 file is Ottley’s edition.',
  }),
  entry({
    work: '049', name: 'Jeremiah', abbr: 'Jer', annotations: 'jeremiah-lxx',
    state: 'released', brentonCode: 'JER',
    note: 'Released pilot. Retain its displaced oracles and chapter-opening Hebrew mapping.',
    reader: {
      bookNum: 24, chapters: 52, morphologyRevision: 3,
      openingTypography: { source: 'ΤΟ', display: 'Τὸ' },
      // Swete III, pp. 232–233 and 244–245. Keep the alphabetic verse suffixes as labels.
      textCorrections: {
        '4:19': ['Tῆν', 'Τὴν'],
        '4:30': ['μiταιον', 'μάταιον'],
        '4:31': ['Σειών·ἐκλυθήσεται', 'Σειών· ἐκλυθήσεται'],
        '5:6': ['sἴσχυσαν', 'ἴσχυσαν'],
        '9:14': ['zxὀπίσω', 'ὀπίσω'],
        '10:5a': ['aἀργύριον', 'ἀργύριον'],
        '10:5b': ['bαἰρόμενα', 'αἰρόμενα'],
      },
    },
  }),
  entry({
    work: '050', name: 'Baruch', abbr: 'Bar', annotations: 'baruch',
    state: 'released', brentonCode: 'BAR',
    note: 'Released LXX-only work with native chapter and verse labels.',
    reader: {
      // LXX-only ID: 1000 + Swete CTS work number.
      bookNum: 1050, chapters: 5,
      title: { name: 'Baruch', abbr: 'Bar' },
      openingTypography: { source: 'ΚAI', display: 'Καὶ' },
      // Swete III, pp. 354–355. The second word is hyphenated at a printed line break.
      textCorrections: {
        '2:24': ['οὓ ς', 'οὓς'],
        '3:3': ['ἀπολ. λύμενοι', 'ἀπολλύμενοι'],
      },
    },
  }),
  entry({ work: '051', name: 'Lamentations', abbr: 'Lam', annotations: 'lamentations', state: 'pending', note: 'Review before release.' }),
  entry({
    work: '052', name: 'Letter of Jeremiah', abbr: 'EpJer', annotations: 'letter-of-jeremiah',
    state: 'blocked', blockReason: 'parser',
    note: 'Swete puts 72 verse divisions directly under the work. Support a chapterless native reference.',
  }),
  entry({ work: '053', name: 'Ezekiel', abbr: 'Ezek', annotations: 'ezekiel', state: 'pending', note: 'Review before release.' }),
  entry({ work: '054', name: 'Susanna (Old Greek)', abbr: 'Sus-OG', annotations: 'susanna', state: 'pending', note: 'Separate Old Greek work.' }),
  entry({ work: '055', name: 'Susanna (Theodotion)', abbr: 'Sus-Th', annotations: 'susanna-theodotion', state: 'pending', note: 'Separate Theodotion work.' }),
  entry({ work: '056', name: 'Daniel (Old Greek)', abbr: 'Dan-OG', annotations: 'daniel', state: 'pending', note: 'Separate Old Greek work.' }),
  entry({ work: '057', name: 'Daniel (Theodotion)', abbr: 'Dan-Th', annotations: 'daniel-theodotion', state: 'pending', note: 'Separate Theodotion work.' }),
  entry({ work: '058', name: 'Bel and the Dragon (Old Greek)', abbr: 'Bel-OG', annotations: 'bel-and-the-dragon', state: 'pending', note: 'Separate Old Greek work.' }),
  entry({ work: '059', name: 'Bel and the Dragon (Theodotion)', abbr: 'Bel-Th', annotations: 'bel-and-the-dragon-theodotion', state: 'pending', note: 'Separate Theodotion work.' }),
  entry({
    id: 'swete:judges-b', work: null, name: 'Judges (Vaticanus)', abbr: 'Jdg-B',
    annotations: 'judges-vaticanus-b', state: 'blocked', blockReason: 'source',
    note: 'Acquire a pinned transcription of the separate witness.',
  }),
  entry({
    id: 'swete:tobit-s', work: null, name: 'Tobit (Sinaiticus)', abbr: 'Tob-S',
    annotations: 'tobit-sinaiticus', state: 'blocked', blockReason: 'source',
    note: 'Acquire a pinned transcription of the separate witness.',
  }),
  entry({
    id: 'swete:enoch', work: null, name: 'Enoch (Greek fragments)', abbr: '1En-Gr',
    annotations: null, state: 'blocked', blockReason: 'source',
    note: 'Volume III includes Greek fragments. Pin a licensed edition-faithful transcription and preserve the fragment references.',
  }),
];

export function findLxxManifestEntry(idOrWork: string): LxxManifestEntry | undefined {
  return LXX_MANIFEST.find((item) => item.id === idOrWork || item.work === idOrWork);
}
