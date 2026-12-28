import { bookInfo, type BookInfo } from './books';

export type OtEdition = 'hebrew' | 'lxx';

interface LxxWork {
  bookNum: number;
  chapters: number;
  chapterLabels?: readonly string[];
  /** First1KGreek CTS work number, independent of the reader's book number. */
  work: string;
  annotations?: string;
  morphologyRevision?: number;
  textCorrections?: Readonly<Record<string, readonly [string, string]>>;
  openingTypography?: { source: string; display: string };
  /** Supply a title for a Greek book or edition without a shared Hebrew entry. */
  title?: Pick<BookInfo, 'name' | 'abbr'>;
}

export const LXX_WORKS: readonly LxxWork[] = [
  {
    bookNum: 1, chapters: 50, work: '001', annotations: 'genesis',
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
  {
    bookNum: 19, chapters: 151, work: '027', annotations: 'psalms-lxx',
    openingTypography: { source: 'ΜΑΚAPΙΟΣ', display: 'Μακάριος' },
  },
  {
    bookNum: 32, chapters: 4, work: '041', annotations: 'jonah', morphologyRevision: 3,
    openingTypography: { source: 'ΚΑΙ', display: 'Καὶ' },
    // First1KGreek transcription slips verified against Swete III, pp. 48, 50, 52.
    textCorrections: {
      '1:7': ['εἶπευ ἕκαστος', 'εἶπεν ἕκαστος'],
      '2:5': ['τὸν λαὸν τὸν ἅγιόν', 'τὸν ναὸν τὸν ἅγιόν'],
      '4:5': ['ἐν σκιῷ', 'ἐν σκιᾷ'],
    },
  },
  {
    bookNum: 34, chapters: 3, work: '042', annotations: 'nahum',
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
  {
    bookNum: 35, chapters: 3, work: '043', annotations: 'habakkuk',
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
  {
    bookNum: 36, chapters: 3, work: '044', annotations: 'zephaniah',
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
  {
    bookNum: 24, chapters: 52, work: '049', annotations: 'jeremiah-lxx', morphologyRevision: 3,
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
  {
    // LXX-only ID: 1000 + Swete CTS work number.
    bookNum: 1050, chapters: 5, work: '050', annotations: 'baruch',
    title: { name: 'Baruch', abbr: 'Bar' },
    openingTypography: { source: 'ΚAI', display: 'Καὶ' },
    // Swete III, pp. 354–355. The second word is hyphenated at a printed line break.
    textCorrections: {
      '2:24': ['οὓ ς', 'οὓς'],
      '3:3': ['ἀπολ. λύμενοι', 'ἀπολλύμενοι'],
    },
  },
];

export const LXX_BOOKS: BookInfo[] = LXX_WORKS.map(({ bookNum, chapters, chapterLabels, title }) => {
  const names = title ?? bookInfo('ot', bookNum);
  if (!names) throw new Error(`Missing Septuagint book title for ${bookNum}`);
  if (chapterLabels && (chapterLabels.length !== chapters || new Set(chapterLabels).size !== chapters)) {
    throw new Error(`Invalid chapter labels for ${names.name}`);
  }
  return { testament: 'ot', num: bookNum, chapters, chapterLabels, name: names.name, abbr: names.abbr };
});

export const LXX_REVISION = 'eb81494731fd632f582c4b94634127bdbd596b43';
export const LXX_SOURCE = 'first1kgreek-swete-tei';
// Invalidate normalized chapters and morphology responses produced before
// the current alignment rules. Keep the old keys for offline readers.
export const LXX_TOKENIZATION_REVISION = 'gloss-review-3';
export const LXX_CACHE_SOURCE = `${LXX_SOURCE}-v2`;

export function lxxBookUrl(bookNum: number): string {
  const work = LXX_WORKS.find((entry) => entry.bookNum === bookNum)?.work;
  if (!work) throw new Error('This book is not yet available in Greek.');
  const dir = `tlg${work}`;
  return `https://raw.githubusercontent.com/OpenGreekAndLatin/First1KGreek/${LXX_REVISION}/data/tlg0527/${dir}/tlg0527.${dir}.1st1K-grc1.xml`;
}

// Greek Jeremiah 25–52, in Swete order. Entries are the Hebrew chapters
// containing the corresponding opening passage (see docs/data-sources-and-licenses.md).
const jeremiah = [
  25, 49, 50, 51, 47, 49, 48, 25, 26, 27, 28, 29, 30, 31,
  32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 52,
];

interface ChapterStart {
  chapter: number;
  verse?: number;
}

/** Chapter opening, with explicit verse targets where Greek combines chapters. */
export function counterpartStart(
  bookNum: number,
  chapter: number,
  from: OtEdition,
): ChapterStart | undefined {
  const towardGreek = from === 'hebrew';
  if (bookNum === 1 || (bookNum === 32 && chapter >= 1 && chapter <= 4) ||
      (bookNum === 35 && chapter >= 1 && chapter <= 3)) return { chapter };
  if (bookNum === 36) {
    if (chapter === 1 || chapter === 2) return { chapter };
    // The Greek chapter starts with Nineveh (WLC 2:15); the WLC chapter
    // starts with the woe against the city in Swete 3:2.
    if (chapter === 3) return towardGreek ? { chapter: 3, verse: 2 } : { chapter: 2, verse: 15 };
    return undefined;
  }
  if (bookNum === 34) {
    if (chapter === 1 || chapter === 3) return { chapter };
    // WLC 2:1 spans the messenger passage and the closing clause that Swete
    // places at 2:1. When opening the Greek, start at the messenger passage.
    if (chapter === 2) return towardGreek ? { chapter: 1, verse: 15 } : { chapter: 2, verse: 1 };
    return undefined;
  }
  if (bookNum === 19) {
    if (chapter === 151) return undefined;
    if (chapter <= 8 || chapter >= 148) {
      return { chapter };
    }
    if (towardGreek) {
      if (chapter === 10) return { chapter: 9, verse: 22 };
      if (chapter === 115) return { chapter: 113, verse: 9 };
      if (chapter === 116) return { chapter: 114 };
      return { chapter: chapter === 9 ? 9 : chapter - 1 };
    }
    if (chapter === 9) return { chapter: 9 };
    if (chapter === 113) return { chapter: 114 };
    if (chapter === 114) return { chapter: 116 };
    if (chapter === 115) return { chapter: 116, verse: 10 };
    if (chapter === 147) return { chapter: 147, verse: 12 };
    return { chapter: chapter + 1 };
  }
  if (bookNum === 24) {
    if (chapter <= 24) return { chapter };
    if (!towardGreek) {
      if (chapter === 26) return { chapter: 49, verse: 34 };
      if (chapter === 32) return { chapter: 25, verse: 15 };
      const hebrew = jeremiah[chapter - 25];
      return hebrew === undefined ? undefined : { chapter: hebrew };
    }
    if (chapter === 45) return { chapter: 51, verse: 31 };
    if (chapter === 46) return { chapter: 26, verse: 2 };
    if (chapter === 49) return { chapter: 30 };
    const index = jeremiah.indexOf(chapter);
    return index === -1 ? undefined : { chapter: index + 25 };
  }
  return undefined;
}
