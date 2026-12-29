import type { BookInfo } from './books';

export const LXX_REVISION = 'eb81494731fd632f582c4b94634127bdbd596b43';

export type LxxEditionSuffix = 'grc1' | 'grc2';
export type LxxWorkState = 'released' | 'staged' | 'pending' | 'blocked';
export type LxxBlockReason = 'parser' | 'source';

export type LxxTextCorrection = readonly [string, string] | readonly (readonly [string, string])[];

export interface LxxReaderConfig {
  bookNum: number;
  chapters: number;
  chapterLabels?: readonly string[];
  morphologyRevision?: number;
  textCorrections?: Readonly<Record<string, LxxTextCorrection>>;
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
  filename?: string;
  swetePath?: string;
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
  const hasCtsFile = seed.work !== null && editionSuffix !== null;
  const filename = seed.filename ?? (hasCtsFile ? lxxSweteFilename(seed.work!, editionSuffix!) : null);
  const swetePath = seed.swetePath ?? (filename ? `public/lxx/${filename}` : null);
  return {
    id: seed.id ?? `swete:${seed.work}`,
    work: seed.work,
    editionSuffix,
    ctsUrn: hasCtsFile ? `urn:cts:greekLit:tlg0527.tlg${seed.work}.1st1K-${editionSuffix}` : null,
    filename,
    swetePath,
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
  entry({
    work: '002', name: 'Exodus', abbr: 'Exod', annotations: 'exodus', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 2, chapters: 40, morphologyRevision: 3,
      textCorrections: {
        '34:6': [
          ['παρῆλ- θεν', 'παρῆλθεν'],
          ['θεὸςοἰκτείρ- μῶν', 'θεὸς οἰκτείρμων'],
        ],
        '34:15': ['οὕτων', 'αὐτῶν'],
      },
    },
  }),
  entry({
    work: '003', name: 'Leviticus', abbr: 'Lev', annotations: 'leviticus', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 3, chapters: 27, morphologyRevision: 3,
      openingTypography: { source: 'KAI', display: 'Καὶ' },
    },
  }),
  entry({
    work: '004', name: 'Numbers', abbr: 'Num', annotations: 'numbers', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 4, chapters: 36, morphologyRevision: 3,
      openingTypography: { source: 'KAI', display: 'Καὶ' },
    },
  }),
  entry({
    work: '005', name: 'Deuteronomy', abbr: 'Deut', annotations: 'deuteronomy', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 5, chapters: 34, morphologyRevision: 3,
      openingTypography: { source: 'OYTOI', display: 'Οὗτοι' },
    },
  }),
  entry({
    work: '006', name: 'Joshua', abbr: 'Josh', annotations: 'joshua-vaticanus-b', state: 'staged',
    note: 'CTS metadata names Vaticanus and Alexandrinus. Audit manuscript-specific alignment before final release.',
    reader: { bookNum: 6, chapters: 24 },
  }),
  entry({
    work: '008', name: 'Judges (Alexandrinus)', abbr: 'Jdg-A', annotations: 'judges', state: 'staged',
    note: 'Alexandrinus only in this pin. Compare witness-specific morphology and acquire the Vaticanus text separately.',
    reader: { bookNum: 1008, chapters: 21, title: { name: 'Judges (Alexandrinus)', abbr: 'Jdg-A' } },
  }),
  entry({
    work: '010', name: 'Ruth', abbr: 'Ruth', annotations: 'ruth', state: 'staged', holdback: true,
    note: 'Validation holdback (narrative). Accessible in reader (partially reviewed).',
    reader: { bookNum: 8, chapters: 4 },
  }),
  entry({ work: '011', name: '1 Kingdoms', abbr: '1Kgd', annotations: '1-samuel', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: { bookNum: 9, chapters: 31, title: { name: '1 Kingdoms', abbr: '1Kgd' } } }),
  entry({ work: '012', name: '2 Kingdoms', abbr: '2Kgd', annotations: '2-samuel', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: { bookNum: 10, chapters: 24, title: { name: '2 Kingdoms', abbr: '2Kgd' } } }),
  entry({
    work: '013', name: '3 Kingdoms', abbr: '3Kgd', annotations: '1-kings', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 11, chapters: 22, title: { name: '3 Kingdoms', abbr: '3Kgd' },
      textCorrections: {
        '1:2': ['Ζητηςάτωσαν', 'Ζητησάτωσαν'],
        '1:9': ['ἐθυςίασεν', 'ἐθυσίασεν'],
        '1:10': ['ἀδελθὸν', 'ἀδελφὸν'],
        '1:11': ['ἔγων', 'ἔγνω'],
        '1:13': ['δεῖ ρο', 'δεῦρο'],
        '1:17': ['Δαλωμὼν', 'Σαλωμὼν'],
        '1:24': [['βασιλεπυ', 'βασιλεῦ'], ['βασιλεώσει', 'βασιλεύσει'], ['ὁπίαω', 'ὀπίσω']],
        '1:25': [['τἰς', 'εἰς'], ['εἐσθίοντες', 'ἐσθίοντες']],
        '1:29': ['Κύπιος', 'Κύριος'],
        '1:33': ['Δάβετε', 'Λάβετε'],
        '1:34': [['Ἰσρήλ', 'Ἰσραήλ'], ['Σαμωμών', 'Σαλωμών']],
        '1:39': [['κεπατίνῃ', 'κερατίνῃ'], ['ἶπεν', 'εἶπεν']],
        '1:40': ['εὐφροςύνην', 'εὐφροσύνην'],
        '1:43': [['ἀπεδρίθη', 'ἀπεκρίθη'], ['ἐβαςίλευσεν', 'ἐβασίλευσεν']],
        '1:47': ['Ἀγαθόναι', 'Ἀγαθύναι'],
        '1:50': ['προςώπου', 'προσώπου'],
        '2:12': ['αὐτοῦ σὐτοῦ', 'αὐτοῦ'],
        '2:17': ['κώσει', 'δώσει'],
        '2:20': ['ἀποστέψω', 'ἀποστρέψω'],
        '2:24': ['σήμεπον', 'σήμερον'],
        '2:25': ['Ἀδωνέας', 'Ἀδωνείας'],
        '2:26': ['ἀκαουχήθης', 'ἐκακουχήθης'],
        '2:27': [['ἡῆμα', 'ῥῆμα'], ['ἀλάλησεν', 'ἐλάλησεν']],
        '2:28': ['σκήωμα', 'σκήνωμα'],
        '2:29': ['ακὶ', 'καὶ'],
        '2:30': ['ἦθεν', 'ἦλθεν'],
        '2:31': [['θάφεις', 'θάψεις'], ['αήμεπον', 'σήμερον'], ['δω- ρεὰν', 'δωρεὰν']],
        '2:32': [['Κύροις', 'Κύριος'], ['αὐ- τοῦ', 'αὐτοῦ'], ['ἀπήωτησεν', 'ἀπήντησεν'], ['δυςὶν', 'δυσὶν']],
        '2:35b': ['πάνντων', 'πάντων'],
        '2:35k': ['πόεις', 'πόλεις'],
        '2:35o': [['ἀθῳώςῃς', 'ἀθῳώσῃς'], ['γνώςῃ', 'γνώσῃ']],
        '2:36': ['ἐξελεύςῃ', 'ἐξελεύσῃ'],
        '2:37': [['ἡμέμᾳ', 'ἡμέρᾳ'], ['γνώςῃ', 'γνώσῃ'], ['κεθαλήν', 'κεφαλήν']],
        '2:39': ['Ἀμηςὰ', 'Ἀμησὰ'],
        '2:42': ['γνώςῃ', 'γνώσῃ'],
        '2:44': ['ἀνταπέδκεν', 'ἀνταπέδωκεν'],
        '2:45': ['νὐλογημένος', 'εὐλογημένος'],
        '2:46': ['ἀνέλεν', 'ἀνεῖλεν'],
        '2:46a': [['Kκαὶ', 'Καὶ'], ['ἐσθίουτες', 'ἐσθίοντες']],
        '2:46g': [['Ἰσυδὰ', 'Ἰουδὰ'], ['Βηρςάβεε', 'Βηρσάβεε']],
        '2:46i': ['χιλάδες', 'χιλιάδες'],
        '2:46j': ['ἀπῖο', 'ἀπὸ'],
        '2:46l': ['ἐβαςίλευσεν', 'ἐβασίλευσεν'],
        '2:46n': ['Βαςὰ', 'Βασὰ'],
        '3:6': [['Σαλωμώνβ', 'Σαλωμών'], ['δικαιοςύνῃ', 'δικαιοσύνῃ']],
        '3:9': [['δικαιοςύνῃ', 'δικαιοσύνῃ'], ['συνειῖν', 'συνιεῖν']],
        '3:12': ['ςὺ', 'σὺ'],
        '3:13': ['πλῦτον', 'πλοῦτον'],
        '3:15': ['παργίνεται', 'παραγίνεται'],
        '3:17': ['αἥτη', 'αὕτη'],
        '3:18': [['ἐγεηήθη', 'ἐγενήθη'], ['αἥτη', 'αὕτη']],
        '3:19': ['ὁυίὸς', 'ὁ υἱὸς'],
        '3:23': [['λέυεις', 'λέγεις'], ['ὁτευνηκώς', 'ὁ τεθνηκώς']],
        '3:24': ['προσήνεεγκαν', 'προσήνεγκαν'],
        '3:26': [['ἀπεεκρίθη', 'ἀπεκρίθη'], ['θανταώσητε', 'θανατώσητε'], ['εἦπεν', 'εἶπεν']],
        '3:27': [['εἰπούςῃ', 'εἰπούσῃ'], ['θανταώσητε', 'θανατώσητε']],
        '3:28': [['ἐφοβήρησαν', 'ἐφοβήθησαν'], ['δικαίωα', 'δικαίωμα']],
        '4:7': ['Σαλωμὲν', 'Σαλωμὼν'],
        '4:9': ['βαιθςάμυς', 'Βαιθσάμυς'],
        '4:16': ['νἱὸς', 'υἱὸς'],
        '4:18': ['Βασάμν', 'Βασάν'],
        '4:20': ['οἵτως', 'οὕτως'],
        '4:22': ['τα[πυτα', 'τα[ῦτα'],
        '4:23': ['δορκόδων δορκάδων', 'δορκάδων'],
        '4:24': ['κυκλόξεν', 'κυκλόθεν'],
        '4:26': ['φρόησιν', 'φρόνησιν'],
        '4:27': [['ἐεσοξίσατο', 'ἐσοφίσατο'], ['Γαιξὰν', 'Γαιθὰν']],
        '4:29': [['κ΄δρου', 'κέδρου'], ['ἐκπορευομένηνης', 'ἐκπορευομένης']],
        '5:2': ['Σαλω- μὼν', 'Σαλωμὼν'],
        '5:3': [['τροςώπου', 'προσώπου'], ['κυκλωςάντων', 'κυκλωσάντων']],
        '5:5': [['Οἰκο- δομήσω', 'Οἰκοδομήσω'], ['Κυπίου', 'Κυρίου']],
        '5:6': ['κοψάτωςάν', 'κοψάτωσάν'],
        '5:7': ['ἐγεωήθη', 'ἐγενήθη'],
        '5:8': ['θέλγμά', 'θέλημά'],
        '5:9': ['καάξουστν', 'κατάξουσιν'],
        '5:11': ['εκδίδου', 'ἐδίδου'],
        '5:12': ['μέσοον', 'μέσον'],
        '5:13': ['αὐτδρῶν', 'ἀνδρῶν'],
        '5:14': ['ηνί', 'μηνί'],
        '5:17': ['τεσσεεερακοστῇ', 'τεσσερακοστῷ'],
        '6:7': ['κήχει', 'πήχει'],
        '6:9': ['καρυπτάς', 'κρυπτάς'],
        '6:10': ['κακλόθεν', 'κυκλόθεν'],
        '6:11': ['ἐπιλαμβάνωται', 'ἐπιλαμβάνωνται'],
        '6:12': [['πέλεκθς', 'πέλεκυς'], ['οἲτῳ', 'οἴκῳ']],
        '6:13': ['τριώοφα', 'τριώροφα'],
        '6:18': [['μέςῳ', 'μέσῳ'], ['κιβωτ]ν', 'κιβωτὸ]ν']],
        '6:22': ['πήχεων χεων', 'πήχεων'],
        '6:24': ['χεροὺς', 'χεροὺβ'],
        '6:25': ['πήει', 'πήχει'],
        '6:26': [['μέςῳ', 'μέσῳ'], ['ἥυπτετο', 'ἥπτετο'], ['μέςῶ', 'μέσῳ']],
        '6:30': ['δυβεὶρ', 'δαβεὶρ'],
        '6:32': ['πιυχαὶ', 'πτυχαὶ'],
        '6:34': [['κέθρου', 'κέδρου'], ['ᾠ κοδόμησε', 'ᾠκοδόμησε'], ['π ρόσωπον', 'πρόσωπον']],
        '7:2': ['φθυλῆς', 'φυλῆς'],
        '7:4': ['πήδχεις', 'πήχεις'],
        '7:36': ['χρυςσᾶσ', 'χρυσᾶς'],
        '7:48': ['ἀπελε- κήτων', 'ἀπελεκήτων'],
        '8:7': [['διαπε- πετασμενα', 'διαπεπετασμένα'], ['περιε- κάλυπτον', 'περιεκάλυπτον']],
        '8:8': ['κεφα- λαὶ', 'κεφαλαὶ'],
        '8:18': ['ἐποςιησας', 'ἐποίησας'],
        '8:54': ['ἀνέστηἀπὸ', 'ἀνέστη ἀπὸ'],
        '8:65': ['ᾠκοδό- μησεν', 'ᾠκοδόμησεν'],
        '9:3': ['πεποίηκάσοι', 'πεποίηκά σοι'],
        '10:13': ['ἀπε- στράφη', 'ἀπεστράφη'],
        '10:19': ['λέ ουτες', 'λέοντες'],
        '11:28': ['ἄνθρωφραγμὸν πος', 'ἄνθρωπος'],
        '12:24a': ['Ἰεπου- σαλήμ', 'Ἰερουσαλήμ'],
        '12:24b': ['ἐπαιρό- μενος', 'ἐπαιρόμενος'],
        '12:24d': [['Σου- σακεὶμ', 'Σουσακεὶμ'], ['ἀπελεύ- σομαι', 'ἀπελεύσομαι']],
        '12:24f': ['ᾠκοδό- μησεν', 'ᾠκοδόμησεν'],
        '12:24t': ['πλαηςίον', 'πλησίον'],
        '12:27': ['θνςίαν', 'θυσίαν'],
        '12:28': ['ἀναγα- γόντες', 'ἀναγαγόντες'],
        '13:4': ['θυσια- στήριον', 'θυσιαστήριον'],
        '13:7': ['πρὸν', 'πρὸς τὸν'],
        '15:1': ['XVαβὰθ', 'Ναβὰθ'],
        '15:30': ['ᾧπαρώργισεν', 'ᾧ παρώργισεν'],
        '16:6': ['βασι- λεύει', 'βασιλεύει'],
        '16:16': ['Ἰ σραὴλ', 'Ἰσραὴλ'],
        '18:5': ['ππεριποιηςώμεθα', 'περιποιησώμεθα'],
        '18:28': ['κατε- τέμνοντο', 'κατετέμνοντο'],
        '18:30': ['προςή- γαγεν', 'προσήγαγεν'],
        '18:33': ['ὁλοκαςύτωμα', 'ὁλοκαύτωμα'],
        '18:42': ['ἀν]μέσον', 'ἀνὰ μέσον'],
        '18:44': ['ἅρμασου', 'ἅρμα σου'],
        '18:45': ['οὐρανὸςσυνεσκότασεν', 'οὐρανὸς συνεσκότασεν'],
        '20:4': ['πρόσω- πον', 'πρόσωπον'],
        '20:5': ['γυνὴαὐτοὺ', 'γυνὴ αὐτοῦ'],
        '20:17': ['π ρὸς', 'πρὸς'],
        '20:24': ['τεθνη- κότα', 'τεθνηκότα'],
        '21:6': ['σουκαὶ', 'σου καὶ'],
        '21:7': ['καὶπερὶ', 'καὶ περὶ'],
        '21:9': [['πρὸςτὸν', 'πρὸς τὸν'], ['δυνήσομαιποιῆσαι', 'δυνήσομαι ποιῆσαι']],
        '21:23': ['δὲπολεμήσωμεν', 'δὲ πολεμήσωμεν'],
        '21:24': ['ἕκαστονεἰς', 'ἕκαστον εἰς'],
        '21:29': ['πεζῶνμιᾷ', 'πεζῶν μιᾷ'],
        '21:30': ['οἶκοντοῦ', 'οἶκον τοῦ'],
        '21:31': ['Οἶδαὅτι', 'Οἶδα ὅτι'],
        '21:32': ['Εἰἔτι', 'Εἰ ἔτι'],
        '21:33': ['εἶπονἈδελφός', 'εἶπον Ἀδελφός'],
        '22:26': ['Ἰςὰς', 'Ἰσὰς'],
      },
    },
  }),
  entry({
    work: '014', name: '4 Kingdoms', abbr: '4Kgd', annotations: '2-kings', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 12, chapters: 25, title: { name: '4 Kingdoms', abbr: '4Kgd' },
      textCorrections: {
        '1:3': ['ἐπεζητῆσαι', 'ἐπιζητῆσαι'],
        '1:6': [['ἐπι- στράφητε', 'ἐπιστράφητε'], ['λέηει', 'λέγει']],
        '1:12': [['ἄνυρωπος', 'ἄνθρωπος'], ['τῦρ', 'πῦρ'], ['κατέφαυγεν', 'κατέφαγεν']],
        '1:13': ['πενήκοντα', 'πεντήκοντα'],
        '1:18a': ['Ἰωσαφᾶρ', 'Ἰωσαφὰθ'],
        '1:18b': [['τοὸ', 'τὸ'], ['ἀδελφοὶ αὐποῦ', 'ἀδελφοὶ αὐτοῦ'], ['μήτηρ αὐποῦ', 'μήτηρ αὐτοῦ']],
        '2:1': [['ἐγέγετο', 'ἐγένετο'], ['ἐεπορεύθη', 'ἐπορεύθη'], ['Ἰερεειχώ', 'Ἰερειχώ']],
        '2:2': ['Βαιξήλ', 'Βαιθήλ'],
        '2:3': [['νἱὶ', 'υἱοὶ'], ['προψητων', 'προφητῶν'], ['σιωπῶτε', 'σιωπᾶτε']],
        '2:4': [['Ἠλειοὺπρὸς', 'Ἠλειοὺ πρὸς'], ['Ἰερεικύ', 'Ἰερειχώ']],
        '2:5': ['Ἰερειχὼπρὸς', 'Ἰερειχὼ πρὸς'],
        '2:6': ['ἀμψότεροι', 'ἀμφότεροι'],
        '2:7': [['προψητῶν', 'προφητῶν'], ['ἐεναντίας', 'ἐναντίας']],
        '2:10': ['Ἠλειού’]', 'Ἠλειού]'],
        '2:16': ['πεντήκοντα κοντα', 'πεντήκοντα'],
        '2:22': ['ἐλάλησεν. σεν.', 'ἐλάλησεν.'],
        '2:24': ['κα ἰδοὺ', 'καὶ ἰδοὺ'],
        '3:3': ['Ἰ βοὰμ', 'Ἰεροβοὰμ'],
        '3:10': ['Μάβ', 'Μωάβ'],
        '3:21': ['πολεαὐτούς', 'πολεμῆσαι αὐτούς'],
        '3:24': ['αὐτλῶν', 'αὐτῶν'],
        '3:26': ['ἠδυνήθησαν. θησαν.', 'ἠδυνήθησαν.'],
        '4:1': ['Ἐλεισαῖς', 'Ἐλεισαῖε'],
        '4:5': ['ἐπλήσθησ', 'ἐπλήσθησαν'],
        '4:9': [['κα εἶπεν', 'καὶ εἶπεν'], ['Ἰδουὺ', 'Ἰδοὺ']],
        '4:13': ['δυνά- μεως', 'δυνάμεως'],
        '4:22': ['τοῦ ἀ τοῦ', 'τοῦ ἀνθρώπου τοῦ'],
        '4:25': ['Ἐλεισῖε', 'Ἐλεισαῖε'],
        '4:29': ['Ἐλεισῖε', 'Ἐλεισαῖε'],
        '4:31': [['ωπον', 'πρόσωπον'], ['στρεψεν', 'ἐπέστρεψεν'], ['Οὐκ ἠ τὸ', 'Οὐκ ἠγέρθη τὸ']],
        '4:38': ['Ἐλεισααῖε', 'Ἐλεισαῖε'],
        '5:1': ['λελε- πρωμένος', 'λελεπρωμένος'],
        '5:6': [['Ἰ λέγων', 'Ἰσραὴλ λέγων'], ['ἰδο', 'ἰδοὺ']],
        '5:8': ['βασι- λεὺς', 'βασιλεὺς'],
        '5:15': ['ἐπέεν στρεψεν', 'ἐπέστρεψεν'],
        '5:16': [['Ἐλεσαῖε', 'Ἐλεισαῖε'], ['ῇ Κύριος', 'Ζῇ Κύριος']],
        '5:17': ['γόπμορ', 'γόμορ'],
        '5:18': ['ε λόγῳ', 'ἐν λόγῳ'],
        '5:20': ['ἐνήνο', 'ἐνήνοχεν'],
        '5:27': [['τῷ ί σου', 'τῷ σπέρματί σου'], ['λελεωσει', 'λελεπρωμένος ὡσεὶ']],
        '6:8': ['τινὰ ἐ παρεμβαλῶ', 'τινὰ ἐκεῖ παρεμβαλῶ'],
        '6:11': ['καὶ ἐ αὐτοῦ', 'καὶ ἐκάλεσεν αὐτοῦ'],
        '6:13': ['κα ἀποστείλας', 'καὶ ἀποστείλας'],
        '6:14': ['ἅρμα κα', 'ἅρμα καὶ'],
        '6:15': ['ἀναστῆναι κα', 'ἀναστῆναι καὶ'],
        '6:18': ['κα προσηύξατο', 'καὶ προσηύξατο'],
        '6:19': [['ἄνδερα', 'ἄνδρα'], ['κα ἀπήγαγεν', 'καὶ ἀπήγαγεν']],
        '6:20': [['ἰδέτωτσαν', 'ἰδέτωσαν'], ['αμαρείας.', 'Σαμαρείᾳ.']],
        '6:21': ['Εἰ ς πατάξω', 'Εἰ πατάξας πατάξω'],
        '6:22': [['ῄψμαλώἐν', 'ᾐχμαλώτευσας ἐν'], ['τύπτες', 'τύπτεις']],
        '6:24': [['κα ἀνέβη, κα περιε-', 'καὶ ἀνέβη, καὶ περιεκύκλωσεν']],
        '6:25': [['κα ἰδοὺ', 'καὶ ἰδοὺ'], ['ηντο', 'περιεκάθηντο']],
        '6:32': ['ἀπέστει- λεν', 'ἀπέστειλεν'],
        '7:4': [['ἐὰνκαθίσωμεν', 'ἐὰν καθίσωμεν'], ['ἐμπέσωμενεἰς', 'ἐμπέσωμεν εἰς']],
        '7:5': ['κα ἰδοὺ', 'καὶ ἰδοὺ'],
        '7:7': ['κα ἀπέδρασαν', 'καὶ ἀπέδρασαν'],
        '7:8': [['κα ἔφαγον', 'καὶ ἔφαγον'], ['κα ἱματισμόν', 'καὶ ἱματισμόν'], ['κα εἰσῆλθον', 'καὶ εἰσῆλθον'], ['κα κατέκρυψαν', 'καὶ κατέκρυψαν']],
        '7:9': [['κα εἶπεν', 'καὶ εἶπεν'], ['εὐγαγγελίας', 'εὐαγγελίας'], ['φω- τὸς', 'φωτὸς'], ['ἀναγγγείλωμεν', 'ἀναγγείλωμεν']],
        '7:10': [['κα ἐβόησαν', 'καὶ ἐβόησαν'], ['δεδεμένος κα', 'δεδεμένος καὶ'], ['κα αἱ', 'καὶ αἱ']],
        '7:12': [['κα εἰπεν', 'καὶ εἰπεν'], ['Ἀναγγελῶν', 'Ἀναγγελῶ'], ['κα ἐκρύβησαν', 'καὶ ἐκρύβησαν']],
        '7:15': ['θαμβεῖθαι', 'θαμβεῖσθαι'],
        '7:16': ['καὶ ν ὁ', 'καὶ ἐξῆλθεν ὁ'],
        '7:17': ['συνε- πάτησεν', 'συνεπάτησεν'],
        '8:5': ['τὸν έα', 'τὸν βασιλέα'],
        '8:9': [['ἔάβεμ', 'ἔλαβεν'], ['γἱός', 'Υἱός'], ['ἀπέ- στειλέν', 'ἀπέστειλέν']],
        '8:12': ['ἀναρήξεις', 'ἀναρρήξεις'],
        '8:16': ['Ἀχαὰβ βασιλε', 'Ἀχαὰβ βασιλεῖ'],
        '8:18': ['σραὴλ', 'Ἰσραὴλ'],
        '8:26': ['Ὀχοξείας', 'Ὀχοζείας'],
        '8:27': ['κοθὼς', 'καθὼς'],
        '8:29': ['τῶν ν', 'τῶν πληγῶν ὧν'],
        '9:10': ['Ἰεξάβαλ', 'Ἰεζάβελ'],
        '9:15': ['ἐξελθέτω ἐ', 'ἐξελθέτω ἐκ'],
        '9:16': ['ἰξεῖν', 'ἰδεῖν'],
        '9:18': [['άδε', 'Τάδε'], ['ἀπή', 'ἀπήγγειλεν'], ['ἄηελος', 'ἄγγελος']],
        '9:21': ['Ζαῦξον', 'Ζεῦξον'],
        '9:25': ['Ἰσρανλείτου', 'Ἰσραηλείτου'],
        '9:26': ['κα νῦν', 'καὶ νῦν'],
        '9:30': ['Ἰσραή·', 'Ἰσραήλ·'],
        '10:1': ['κα πρὸς', 'καὶ πρὸς'],
        '10:2': ['κα πόλεις', 'καὶ πόλεις'],
        '10:9': ['κα αὐτόν', 'καὶ αὐτόν'],
        '10:13': ['Τίνες ὑ', 'Τίνες ὑμεῖς'],
        '10:21': ['ἀπολει- πέσθω', 'ἀπολειπέσθω'],
        '10:24': [['εἰσῆλλθεν', 'εἰσῆλθεν'], ['ψυχὴ α', 'ψυχὴ αὐτοῦ']],
        '10:25': ['συνετίλεσεν', 'συνετέλεσεν'],
        '10:29': ['πλ Ἰεροβοὰμ', 'πλὴν Ἰεροβοὰμ'],
        '10:33': ['χείλου', 'χείλους'],
        '11:2': [['καὶ ένων', 'καὶ ἔκρυψεν'], ['Β ν', 'ἔκρυψεν']],
        '11:8': ['ἀποκαὶ ι', 'ἀποθανεῖται'],
        '11:9': [['ἐποίησον', 'ἐποίησαν'], ['πρὸς Ἰ', 'πρὸς Ἰωδᾶε']],
        '11:16': ['πων', 'ἵππων'],
        '11:19': ['τοῦ βα', 'τοῦ βασιλέως'],
        '12:1': ['Ἰερουσαλήν', 'Ἰερουσαλήμ'],
        '13:7': ['ἔθετντο', 'ἔθεντο'],
        '13:8': ['συναστεῖαι', 'δυναστεῖαι'],
        '13:10': ['Ἰσρὴλ', 'Ἰσραὴλ'],
        '13:11': ['ονηρὸν', 'πονηρὸν'],
        '13:14': [['πάτεερ', 'πάτερ'], ['Ἰσπαὴλ', 'Ἰσραὴλ']],
        '13:15': ['Ἐλεισαῖς', 'Ἐλεισαῖε'],
        '13:16': ['τοξῦ', 'τοῦ'],
        '13:17': ['πατέξει', 'πατάξεις'],
        '13:20': ['μονόξωνοι', 'μονόζωνοι'],
        '13:21': [['κα ἐγένετο', 'καὶ ἐγένετο'], ['θαπιόντων', 'θαπτόντων'], ['κα ἔρριψαν', 'καὶ ἔρριψαν'], ['Ἐλεσαῖε', 'Ἐλεισαῖε'], ['ἔξησεν', 'ἔζησεν']],
        '13:23': ['κα Ἰακώβ', 'καὶ Ἰακώβ'],
        '14:7': ['πολέμῳ, κα', 'πολέμῳ, καὶ'],
        '14:10': [['Ἰουμαίαν', 'Ἰδουμαίαν'], ['ἐνδοξά', 'ἐνδοξάσθητι']],
        '14:19': ['Ἰερουδαλήμ', 'Ἰερουσαλήμ'],
        '14:20': ['Ἰερουσολὴμ', 'Ἰερουσαλὴμ'],
        '14:25': ['υἱοῦ ὶ', 'υἱοῦ Ἀμαθὶ'],
        '14:28': [['μήθη', 'ἐκοιμήθη'], ['μετὰ ήλ', 'μετὰ Ἰσραήλ']],
        '15:2': [['κα δύο', 'καὶ δύο'], ['ἐβασίδευσεν', 'ἐβασίλευσεν']],
        '15:17': ['ἐβασίΜαναὴμ', 'ἐβασίλευσεν Μαναὴμ'],
        '15:18': ['κα τὸ', 'καὶ τὸ'],
        '15:23': ['ἐβασλευσεν', 'ἐβασίλευσεν'],
        '15:25': ['Ἀργβ', 'Ἀργὸβ'],
        '15:28': ['ἀφθαλμοῖς', 'ὀφθαλμοῖς'],
        '15:34': [['ἐπ σεν', 'ἐποίησεν'], ['ποτὴρ', 'πατὴρ']],
        '16:9': ['καὶ α καὶ', 'καὶ ἀπῴκισεν καὶ'],
        '16:10': ['κα ἀπέστειλεν', 'καὶ ἀπέστειλεν'],
        '16:12': ['θυσιακαὶ', 'θυσιαστήριον καὶ'],
        '16:13': [['αὐτοῦ ὶ τὴν', 'αὐτοῦ καὶ τὴν'], ['κα προσέχεεν', 'καὶ προσέχεεν']],
        '16:15': ['κα τὴν', 'καὶ τὴν'],
        '16:16': ['κ Οὐρείας', 'καὶ Οὐρείας'],
        '16:18': ['προσώτου προσώπου', 'προσώπου'],
        '16:19': ['βιβλίῳ ν', 'βιβλίῳ λόγων τῶν'],
        '17:6': ['κα ἀπῴκισεν', 'καὶ ἀπῴκισεν'],
        '17:7': ['κα ἐφοβήθησαν', 'καὶ ἐφοβήθησαν'],
        '17:9': ['ἑαυτοῖς ὰ ἐν', 'ἑαυτοῖς ὑψηλὰ ἐν'],
        '17:12': ['ἐλάτευσαν', 'ἐλάτρευσαν'],
        '17:13': ['Φητῶν', 'προφητῶν'],
        '17:20': ['χερὶ', 'χειρὶ'],
        '17:24': ['Σαμάρειαν κα κατῴκησαν', 'Σαμάρειαν καὶ κατῴκησαν'],
        '17:30': [['Βαβθλῶνος', 'Βαβυλῶνος'], ['Ῥοοἱ', 'Ῥοχωβὼθ καὶ οἱ']],
        '17:32': ['κατᾠ κισαν', 'κατῴκισαν'],
        '17:33': ['ἐλάτγρευον', 'ἐλάτρευον'],
        '18:2': ['βασιλεύειον', 'βασιλεύειν'],
        '18:3': ['Δαυεὶε', 'Δαυεὶδ'],
        '18:4': ['Μωυςῆς', 'Μωυσῆς'],
        '18:6': ['Μωυςῇ', 'Μωυσῇ'],
        '18:8': [['Γάξης', 'Γάζης'], ['Φθλασσόντων', 'φυλασσόντων']],
        '18:9': ['Ἐξεκίᾳ', 'Ἐζεκίᾳ'],
        '18:10': ['Ἑξεκίᾳ', 'Ἑζεκίᾳ'],
        '18:11': ['Γωξὰν', 'Γωζὰν'],
        '18:12': ['Μωςῆς', 'Μωσῆς'],
        '18:13': ['τεσσαρεσκαιδεκάῳ', 'τεσσαρεσκαιδεκάτῳ'],
        '18:14': [['ἀπέστελιεν', 'ἀπέστειλεν'], ['ἀγγέ λους', 'ἀγγέλους'], ['Δαχεὶς', 'Λαχεὶς'], ['Ἑξεκίαν', 'Ἑζεκίαν']],
        '18:15': ['Ἑξεκίας', 'Ἑζεκίας'],
        '18:18': ['νἰὸς', 'υἱὸς'],
        '18:26': ['οἱὸς', 'υἱὸς'],
        '18:27': [['καθη- μένους', 'καθημένους'], ['αἠτῶν', 'αὐτῶν']],
        '18:30': ['Ἐςεκίας', 'Ἐζεκίας'],
        '18:33': ['ἕκαστιος', 'ἕκαστος'],
        '19:1': ['διέρρξεν', 'διέρρηξεν'],
        '19:3': ['τικτούςῃ', 'τικτούσῃ'],
        '19:4': ['ἀτέστειλεν', 'ἀπέστειλεν'],
        '19:5': [['παῖες', 'παῖδες'], ['Ἑζεκόυ', 'Ἑζεκίου'], ['τρὸς', 'πρὸς']],
        '19:6': [['ἐβλασφ΄μσαν', 'ἐβλασφήμησαν'], ['παικάρια', 'παιδάρια']],
        '19:7': [['πωεῦμα', 'πνεῦμα'], ['ἀγγείαν', 'ἀγγελίαν'], ['υῇ', 'γῇ']],
        '19:11': [['πάωτα', 'πάντα'], ['ἀναθεματίασαι', 'ἀναθεματίσαι']],
        '19:12': ['Θαε- σθέν', 'Θαεσθέν'],
        '19:15': ['μένος', 'μόνος'],
        '19:16': [['ἄκουσου', 'ἄκουσον'], ['ἄνοικον', 'ἄνοιξον']],
        '19:17': ['ἠρή- μωσαν', 'ἠρήμωσαν'],
        '19:19': ['πῶσαι', 'πᾶσαι'],
        '19:21': [['Ἐξουδένηςέν', 'Ἐξουδένησέν'], ['ἐμυκτήριςέν', 'ἐμυκτήρισέν']],
        '19:26': ['ῤνοικοῦντες', 'ἐνοικοῦντες'],
        '19:27': ['εἴσοδόν σ', 'εἴσοδόν σου'],
        '19:28': ['μου ἐν το', 'μου ἐν τοῖς'],
        '19:29': [['άνατε', 'ἀνατέλλοντα'], ['ἄμητος κα', 'ἄμητος καὶ']],
        '19:36': ['ρίων', 'Ἀσσυρίων'],
        '19:37': ['μαχαφᾳ', 'μαχαίρᾳ'],
        '20:5': ['Ἤκουσα τ', 'Ἤκουσα τῆς'],
        '20:13': ['σίον', 'χρυσίον'],
        '20:17': ['ὑπο- λειφθήσεται', 'ὑπολειφθήσεται'],
        '20:20': ['γεγραμμένα ῳ', 'γεγραμμένα βιβλίῳ'],
        '21:1': ['πεντήκουτα κοντα', 'πεντήκοντα'],
        '21:3': ['ἁκατέσπασεν', 'ἃ κατέσπασεν'],
        '21:6': [['ἐποίνσεν', 'ἐποίησεν'], ['ἐλλὴν', 'θελητὴν']],
        '21:12': ['ἠχή', 'ἠχήσει'],
        '21:19': ['γἱὸς', 'Υἱὸς'],
        '21:22': ['κα οὐκ', 'καὶ οὐκ'],
        '21:24': ['καὶ εν', 'καὶ ἐπάταξεν'],
        '23:4': ['ἄλσει κα πάσῃ', 'ἄλσει καὶ πάσῃ'],
        '23:11': ['εἰόδῳ', 'εἰσόδῳ'],
        '23:12': ['Ἀχάξ', 'Ἀχάζ'],
        '23:16': [['κοτα', 'κατὰ'], ['ἑστάναι Ἰ ἐν', 'ἑστάναι Ἰεροβοὰμ ἐν']],
        '23:17': ['ἐτ ἐπὶ', 'ἐτέλεσεν ἐπὶ'],
        '23:20': ['ἐθυσάασεν', 'ἐθυσίασεν'],
        '23:25': [['κα ἐν', 'καὶ ἐν'], ['κα μετ’', 'καὶ μετ’']],
        '23:27': ['ἀπὶ', 'ἀπὸ'],
        '23:28': ['κα πάντα', 'καὶ πάντα'],
        '23:30': ['κα ἔθαψαν', 'καὶ ἔθαψαν'],
        '23:31': ['θεραειν', 'θεραφεὶν'],
        '24:4': ['κα ἔπλησεν', 'καὶ ἔπλησεν'],
        '24:6': ['ἐβασίεὶμ', 'ἐβασίλευσεν Ἰωακεὶμ'],
        '24:11': ['καὶ ε Ναβουχοδονοσὸρ', 'καὶ εἰσῆλθεν Ναβουχοδονοσὸρ'],
        '24:14': ['ὑκελείφθη λείφθη', 'ὑπελείφθη'],
        '24:15': ['γῆς ἀ ἀποικεσίαν', 'γῆς ἀπήγαγεν ἀποικεσίαν'],
        '24:16': [['πόλεμονν', 'πόλεμον'], ['βαβυῶνοςαβυλῶνος', 'Βαβυλῶνος']],
        '24:17': ['ἐβασίλευλευσεν', 'ἐβασίλευσεν'],
        '24:18': ['Ἰερεμόυ', 'Ἰερεμίου'],
        '24:19': ['ἐ Κυρίου', 'ἐν Κυρίου'],
        '24:20': ['Βαβυ- λῶνος', 'Βαβυλῶνος'],
        '25:6': ['βασιλέα βασιλέα', 'βασιλέα Βαβυλῶνος εἰς'],
        '25:7': ['κίου', 'Σεδεκίου'],
        '25:8': ['Να-', 'Ναβουζαρδὰν'],
        '25:27': [['τῷἐνιαυτῷ', 'τῷ ἐνιαυτῷ'], ['Ιουδακαὶ', 'Ιουδα καὶ']],
      },
    },
  }),
  entry({
    work: '015', name: '1 Chronicles', abbr: '1Chr', annotations: '1-chronicles', state: 'staged',
    note: 'Low automatic coverage. Review divergence and versification before final release.',
    reader: { bookNum: 13, chapters: 29 },
  }),
  entry({ work: '016', name: '2 Chronicles', abbr: '2Chr', annotations: '2-chronicles', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: { bookNum: 14, chapters: 36 } }),
  entry({
    work: '017', name: '1 Esdras', abbr: '1Esd', annotations: '1-esdras', state: 'staged',
    note: 'Separate work from 2 Esdras. No WLC counterpart.',
    reader: { bookNum: 1017, chapters: 9, title: { name: '1 Esdras', abbr: '1Esd' } },
  }),
  entry({
    work: '018', name: '2 Esdras', abbr: '2Esd', annotations: '2-esdras', state: 'staged',
    note: 'Single Swete work. Map openings separately to Ezra and Nehemiah if offering Hebrew switching.',
    reader: { bookNum: 1018, chapters: 23, title: { name: '2 Esdras', abbr: '2Esd' } },
  }),
  entry({
    work: '019', name: 'Esther', abbr: 'Esth', annotations: 'esther-greek', state: 'staged',
    note: 'Keep the prologue and Greek additions in their native order. Chapter numbers differ from reader indices.',
    reader: { bookNum: 17, chapters: 11, chapterLabels: ['prologue', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
  }),
  entry({
    work: '020', name: 'Judith', abbr: 'Jdt', annotations: 'judith', state: 'staged', holdback: true,
    note: 'Validation holdback (Greek-only). Accessible in reader (partially reviewed).',
    reader: { bookNum: 1020, chapters: 16, title: { name: 'Judith', abbr: 'Jdt' } },
  }),
  entry({
    work: '021', name: 'Tobit', abbr: 'Tob', annotations: 'tobit', state: 'staged',
    note: 'Check the Vaticanus/Alexandrinus rendition against the separate Sinaiticus text and analyses.',
    reader: { bookNum: 1021, chapters: 14, title: { name: 'Tobit', abbr: 'Tob' } },
  }),
  entry({ work: '023', name: '1 Maccabees', abbr: '1Macc', annotations: '1-maccabees', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: { bookNum: 1023, chapters: 16, title: { name: '1 Maccabees', abbr: '1Macc' } } }),
  entry({
    work: '024', name: '2 Maccabees', abbr: '2Macc', annotations: '2-maccabees', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      textCorrections: {
        '1:7': [["ἐκατοστοῦ", "ἑκατοστοῦ"], ["τῆ", "τῇ"], ["οὖ", "οὗ"]],
        '1:8': ["ἀἷμα", "αἷμα"],
        '1:11': ["κιωδύνων", "κινδύνων"],
        '1:18': ["Μέλλοντεςς", "Μέλλοντες"],
        '1:19': ["οἵ", "οἱ"],
        '1:23': ["οἵ", "οἱ"],
        '1:27': ["ἔφιδε", "ἔπιδε"],
        '1:28': ["ὑπερηφανία·", "ὑπερηφανίᾳ·"],
        '2:2': ["προσταγμάτων τοῖ", "προσταγμάτων τοῦ"],
        '2:7': ["ἄγνωστοι", "ἄγνωστος"],
        '2:10': ["τοῖ", "τοῦ"],
        '2:12': ["ὡσαύς", "ὡσαύτως"],
        '2:26': ["ἐπιδεδιγμένοις", "ἐπιδεδεγμένοις"],
        '2:32': ["'ρξώμεθα", "ἀρξώμεθα"],
        '3:21': ["προσδοκίον.", "προσδοκίαν."],
        '3:22': ["Ιἱ", "Οἱ"],
        '3:25': [["Ῥύθην", "ῥύδην"], ["ἐνπροθεσίους", "ἐμπροσθίους"]],
        '3:28': ["ἐπεγνωωκότα.", "ἐπεγνωκότα."],
        '3:29': ["ἔριπτο·", "ἔρριπτο·"],
        '3:32': ["σωτηρίς.", "σωτηρίας."],
        '3:33': ["Ὀνίᾳα", "Ὀνίᾳ"],
        '3:37': ["Ἡλιόδωραν", "Ἡλιόδωρον"],
        '3:38': ["ἡ", "ἢ"],
        '4:4': ["Ὄνίας", "Ὀνίας"],
        '4:13': ["ἧυ", "ἦν"],
        '4:16': ["ὦς", "ὡς"],
        '4:19': ["μιερὸς", "μιαρὸς"],
        '4:21': ["ξοῦ", "τοῦ"],
        '4:24': ["ἡ", "ὁ"],
        '4:31': ["κεμένων.", "κειμένων."],
        '4:38': [["ὁλην", "ὅλην"], ["ἐκεῖτὸν", "ἐκεῖ τὸν"]],
        '5:1': ["ἄφοδον", "ἔφοδον"],
        '5:3': ["ἑκατέραων,", "ἑκατέρων,"],
        '5:5': [["λάλας", "λαλιᾶς"], ["κταταλαμβανομένης", "καταλαμβανομένης"]],
        '5:14': ["χεῖρῶν", "χειρῶν"],
        '5:16': ["μιεραις", "μιαραῖς"],
        '5:18': ["ἐπίσκέψιν", "ἐπίσκεψιν"],
        '6:2': ["ΓΑριζειν,", "Γαριζεῖν,"],
        '6:20': ["ὦν", "ὧν"],
        '6:25': [["δᾶ", "διὰ"], ["ζῇν", "ζῆν"]],
        '6:31': ["οὗν", "οὖν"],
        '7:14': ["Αίρετὸν", "Αἱρετὸν"],
        '7:15': ["Ἐχι μένως", "Ἔτι ὁμοίως"],
        '7:16': ["ἰδὸν", "ἰδὼν"],
        '7:22': [["πνεὐμα", "πνεῦμα"], ["ἐκάστου", "ἑκάστου"]],
        '7:25': ["προσκαλεσάΠενος", "προσκαλεσάμενος"],
        '7:27': ["ὡμὸν", "ὠμὸν"],
        '7:34': ["αδήλοις", "ἀδήλοις"],
        '7:38': ["ὀρχὴνμ", "ὀργὴν"],
        '8:3': ["κΠταφθειρομένην", "καταφθειρομένην"],
        '8:5': ["συστέματι,", "συστήματι,"],
        '8:8': ["Συωορῶν", "Συνορῶν"],
        '8:16': ["δεσμίο", "δεσμίοις"],
        '8:23': ["ΘεοΥ", "Θεοῦ"],
        '8:27': ["ὁπ λολογήσαντες", "ὁπλολογήσαντες"],
        '8:30': ["εἶ", "εἰς"],
        '8:32': ["Τιμοθεον", "Τιμόθεον"],
        '9:2': ["βαήθειαν", "βοήθειαν"],
        '9:7': ["ῥοιζῳ", "ῥοίζῳ"],
        '9:9': ["ὥἐστε", "ὥστε"],
        '9:13': ["μιερὸς", "μιαρὸς"],
        '9:18': ["οὺδαμῶς", "οὐδαμῶς"],
        '9:21': ["τόπαων,", "τόπων,"],
        '10:6': [["ὁκτὼ", "ὀκτὼ"], ["ἧσαν", "ἦσαν"]],
        '10:7': [["δε", "δὲ"], ["φοίνιας", "φοίνικας"]],
        '10:9': ["Καὶτὰ", "Καὶ τὰ"],
        '10:12': ["Πτολεμαῖιος", "Πτολεμαῖος"],
        '10:18': ["εὗ", "εὖ"],
        '10:19': ["Ζακχαῖονμ", "Ζακχαῖον"],
        '10:21': ["Μακκαβαίαῳ", "Μακκαβαίῳ"],
        '10:23': ["ὀχυρώμασινμ", "ὀχυρώμασιν"],
        '10:32': ["ὁχύρωμα", "ὀχύρωμα"],
        '10:34': ["τοπου", "τόπου"],
        '12:4': ["αὐτους", "αὐτοὺς"],
        '12:18': ["ἔν", "ἐν"],
        '12:41': ["εὐλογησαντες", "εὐλογήσαντες"],
        '13:10': ["ἐπιβοηθεῖυ", "ἐπιβοηθεῖν"],
        '14:24': ["προσωπῳ·", "προσώπῳ·"],
        '14:26': ["Ο δὲ", "Ὁ δὲ"],
        '14:38': [["Ἰουδαισμοῦ,", "Ἰουδαϊσμοῦ,"], ["τοῦ Ἰουδαισμοῦ", "τοῦ Ἰουδαϊσμοῦ"]],
        '15:32': ["μιεροῦ", "μιαροῦ"],
      },
      bookNum: 1024, chapters: 15, morphologyRevision: 4,
      openingTypography: { source: 'A ΤΟΙΣ', display: 'Τοῖς' },
      title: { name: '2 Maccabees', abbr: '2Macc' },
    },
  }),
  entry({
    work: '025', name: '3 Maccabees', abbr: '3Macc', annotations: '3-maccabees', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 1025, chapters: 7, morphologyRevision: 3,
      openingTypography: { source: 'Ο ΔΕ', display: 'Ὁ δὲ' },
      title: { name: '3 Maccabees', abbr: '3Macc' },
    },
  }),
  entry({
    work: '026', name: '4 Maccabees', abbr: '4Macc', annotations: '4-maccabees', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 1026, chapters: 18, morphologyRevision: 3,
      openingTypography: { source: 'ΦIΔΟΣOΦΩΤΑΤΟΝ', display: 'Φιλοσοφώτατον' },
      title: { name: '4 Maccabees', abbr: '4Macc' },
    },
  }),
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
    state: 'staged',
    note: 'Parser supports Odes IVa/IVb labels and verseless Ode XIV lines. Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 1028, chapters: 15,
      chapterLabels: ['1', '2', '3', 'iva', 'ivb', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14'],
      title: { name: 'Odes', abbr: 'Odes' },
    },
  }),
  entry({ work: '029', name: 'Proverbs', abbr: 'Prov', annotations: 'proverbs', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: { bookNum: 20, chapters: 29 } }),
  entry({
    work: '030', editionSuffix: null, name: 'Ecclesiastes', abbr: 'Eccl', annotations: 'ecclesiastes',
    filename: 'tlg0527.tlg030.openlxx-grc1.xml',
    swetePath: 'public/lxx/tlg0527.tlg030.openlxx-grc1.xml',
    state: 'staged',
    note: 'Swete transcription sourced from Open LXX (CC0-1.0, gsb.sqlite). Accessible in reader.',
    reader: { bookNum: 21, chapters: 12 },
  }),
  entry({ work: '031', name: 'Song of Songs', abbr: 'Song', annotations: 'song-of-solomon', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: { bookNum: 22, chapters: 8 } }),
  entry({ work: '032', name: 'Job', abbr: 'Job', annotations: 'job-lxx', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: { bookNum: 18, chapters: 42 } }),
  entry({
    work: '033', name: 'Wisdom of Solomon', abbr: 'Wis', annotations: 'wisdom', state: 'staged',
    note: 'Pinned TEI chapter labels jump from 14 to 16 and end at 20. Verify against the print edition before mapping.',
    reader: {
      bookNum: 1033, chapters: 19,
      chapterLabels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '16', '17', '18', '19', '20'],
      title: { name: 'Wisdom of Solomon', abbr: 'Wis' },
    },
  }),
  entry({
    work: '034', editionSuffix: 'grc2', name: 'Sirach', abbr: 'Sir', annotations: 'sirach', state: 'staged',
    note: 'Swete is grc2. The grc1 file is Hart’s Codex 248 transcription.',
    reader: { bookNum: 1034, chapters: 51, title: { name: 'Sirach', abbr: 'Sir' } },
  }),
  entry({
    work: '035', name: 'Psalms of Solomon', abbr: 'PsSol', annotations: 'psalms-of-solomon', state: 'staged',
    note: 'Low automatic coverage. Review verse segmentation and source differences.',
    reader: { bookNum: 1035, chapters: 18, title: { name: 'Psalms of Solomon', abbr: 'PsSol' } },
  }),
  entry({
    work: '036', name: 'Hosea', abbr: 'Hos', annotations: 'hosea', state: 'staged',
    note: 'Native chapter identity before adding any Hebrew counterpart map.',
    reader: { bookNum: 28, chapters: 14 },
  }),
  entry({ work: '037', name: 'Amos', abbr: 'Amos', annotations: 'amos', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: { bookNum: 30, chapters: 9 } }),
  entry({ work: '038', name: 'Micah', abbr: 'Mic', annotations: 'micah', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: { bookNum: 33, chapters: 7 } }),
  entry({
    work: '039', name: 'Joel', abbr: 'Joel', annotations: 'joel', state: 'staged',
    note: 'Preserve the three Swete chapter labels. Review the Hebrew chapter boundaries separately.',
    reader: {
      bookNum: 29, chapters: 3, morphologyRevision: 3,
      openingTypography: { source: 'ΛΟΓΟΣ ΟΣ', display: 'Λόγος' },
    },
  }),
  entry({ work: '040', name: 'Obadiah', abbr: 'Obad', annotations: 'obadiah', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: { bookNum: 31, chapters: 1 } }),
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
    work: '045', name: 'Haggai', abbr: 'Hag', annotations: 'haggai', state: 'staged', holdback: true,
    note: 'Validation holdback (short prophetic). Check the two unaligned verses and chapter boundaries against WLC.',
    reader: { bookNum: 37, chapters: 2 },
  }),
  entry({ work: '046', name: 'Zechariah', abbr: 'Zech', annotations: 'zechariah', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: { bookNum: 38, chapters: 14 } }),
  entry({ work: '047', name: 'Malachi', abbr: 'Mal', annotations: 'malachi', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: { bookNum: 39, chapters: 4 } }),
  entry({
    work: '048', name: 'Isaiah', abbr: 'Isa', annotations: 'isaiah',
    state: 'staged',
    note: 'Parser handles 32:head as a heading on 32:1. The grc2 file is Ottley’s edition. Accessible in reader (partially reviewed).',
    reader: { bookNum: 23, chapters: 66 },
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
  entry({
    work: '051', name: 'Lamentations', abbr: 'Lam', annotations: 'lamentations', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 25, chapters: 5, morphologyRevision: 3,
      openingTypography: { source: 'Ἄλεφ.Πῶς', display: 'Ἄλεφ. Πῶς' },
    },
  }),
  entry({
    work: '052', name: 'Letter of Jeremiah', abbr: 'EpJer', annotations: 'letter-of-jeremiah',
    state: 'staged',
    note: 'Parser supports chapterless native references (72 verses + superscription). Accessible in reader (partially reviewed).',
    reader: { bookNum: 1052, chapters: 1, chapterLabels: [''], title: { name: 'Letter of Jeremiah', abbr: 'EpJer' } },
  }),
  entry({ work: '053', name: 'Ezekiel', abbr: 'Ezek', annotations: 'ezekiel', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: { bookNum: 26, chapters: 48 } }),
  entry({ work: '054', name: 'Susanna (Old Greek)', abbr: 'Sus-OG', annotations: 'susanna', state: 'staged', note: 'Separate Old Greek work.', reader: { bookNum: 1054, chapters: 1, title: { name: 'Susanna (Old Greek)', abbr: 'Sus-OG' } } }),
  entry({ work: '055', name: 'Susanna (Theodotion)', abbr: 'Sus-Th', annotations: 'susanna-theodotion', state: 'staged', note: 'Separate Theodotion work.', reader: { bookNum: 1055, chapters: 1, title: { name: 'Susanna (Theodotion)', abbr: 'Sus-Th' } } }),
  entry({
    work: '056', name: 'Daniel (Old Greek)', abbr: 'Dan-OG', annotations: 'daniel', state: 'staged',
    note: 'Separate Old Greek work.',
    reader: {
      bookNum: 1056, chapters: 12, morphologyRevision: 3,
      openingTypography: { source: 'ΕΙΙΙ', display: 'Ἐπὶ' },
      title: { name: 'Daniel (Old Greek)', abbr: 'Dan-OG' },
    },
  }),
  entry({
    work: '057', name: 'Daniel (Theodotion)', abbr: 'Dan-Th', annotations: 'daniel-theodotion', state: 'staged',
    note: 'Separate Theodotion work.',
    reader: {
      bookNum: 1057, chapters: 12, morphologyRevision: 3,
      openingTypography: { source: 'En', display: 'Ἐν' },
      title: { name: 'Daniel (Theodotion)', abbr: 'Dan-Th' },
    },
  }),
  entry({ work: '058', name: 'Bel and the Dragon (Old Greek)', abbr: 'Bel-OG', annotations: 'bel-and-the-dragon', state: 'staged', note: 'Separate Old Greek work.', reader: { bookNum: 1058, chapters: 1, title: { name: 'Bel and the Dragon (Old Greek)', abbr: 'Bel-OG' } } }),
  entry({ work: '059', name: 'Bel and the Dragon (Theodotion)', abbr: 'Bel-Th', annotations: 'bel-and-the-dragon-theodotion', state: 'staged', note: 'Separate Theodotion work.', reader: { bookNum: 1059, chapters: 1, title: { name: 'Bel and the Dragon (Theodotion)', abbr: 'Bel-Th' } } }),
  entry({
    id: 'swete:judges-b', work: null, name: 'Judges (Vaticanus)', abbr: 'Jdg-B',
    annotations: 'judges-vaticanus-b', state: 'blocked', blockReason: 'source',
    note: 'Acquire a pinned transcription of the separate witness.',
  }),
  entry({
    id: 'swete:tobit-s', work: '022', editionSuffix: null, name: 'Tobit (Sinaiticus)', abbr: 'Tob-S',
    filename: 'tlg0527.tobit-s.openlxx-grc1.xml',
    swetePath: 'public/lxx/tlg0527.tobit-s.openlxx-grc1.xml',
    annotations: 'tobit-sinaiticus', state: 'staged',
    note: 'Sinaiticus Swete witness sourced from Open LXX (CC0-1.0, gsb.sqlite). Accessible in reader.',
    reader: { bookNum: 1022, chapters: 14, title: { name: 'Tobit (Sinaiticus)', abbr: 'Tob-S' } },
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
