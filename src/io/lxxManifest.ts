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
  /** The corrected text in this repository (`public/lxx/...`), or null when missing. */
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
      morphologyRevision: 4,
      bookNum: 1, chapters: 50,
    },
  }),
  entry({
    work: '002', name: 'Exodus', abbr: 'Exod', annotations: 'exodus', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 2, chapters: 40, morphologyRevision: 5,
    },
  }),
  entry({
    work: '003', name: 'Leviticus', abbr: 'Lev', annotations: 'leviticus', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 3, chapters: 27, morphologyRevision: 5,
    },
  }),
  entry({
    work: '004', name: 'Numbers', abbr: 'Num', annotations: 'numbers', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 4, chapters: 36, morphologyRevision: 5,
    },
  }),
  entry({
    work: '005', name: 'Deuteronomy', abbr: 'Deut', annotations: 'deuteronomy', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 5, chapters: 34, morphologyRevision: 5,
    },
  }),
  entry({
    work: '006', name: 'Joshua', abbr: 'Josh', annotations: 'joshua-vaticanus-b', state: 'staged',
    note: 'CTS metadata names Vaticanus and Alexandrinus. Audit manuscript-specific alignment before final release.',
    reader: {
      bookNum: 6,
      chapters: 24,
      morphologyRevision: 5,
    },
  }),
  entry({
    work: '008', name: 'Judges (Alexandrinus)', abbr: 'Jdg-A', annotations: 'judges', state: 'staged',
    note: 'Alexandrinus only in this pin. Compare witness-specific morphology and acquire the Vaticanus text separately.',
    reader: {
      bookNum: 1008,
      chapters: 21,
      title: { name: 'Judges (Alexandrinus)', abbr: 'Jdg-A' },
      morphologyRevision: 5,
    },
  }),
  entry({
    work: '010', name: 'Ruth', abbr: 'Ruth', annotations: 'ruth', state: 'staged', holdback: true,
    note: 'Validation holdback (narrative). Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 8, chapters: 4, morphologyRevision: 3,
    },
  }),
  entry({ work: '011', name: '1 Kingdoms', abbr: '1Kgd', annotations: '1-samuel', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: { bookNum: 9, chapters: 31, title: { name: '1 Kingdoms', abbr: '1Kgd' },
    morphologyRevision: 5,
    } }),
  entry({ work: '012', name: '2 Kingdoms', abbr: '2Kgd', annotations: '2-samuel', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: {
      morphologyRevision: 3, bookNum: 10, chapters: 24, title: { name: '2 Kingdoms', abbr: '2Kgd' },
      } }),
  entry({
    work: '013', name: '3 Kingdoms', abbr: '3Kgd', annotations: '1-kings', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      morphologyRevision: 4,
      bookNum: 11, chapters: 22, title: { name: '3 Kingdoms', abbr: '3Kgd' },
    },
  }),
  entry({
    work: '014', name: '4 Kingdoms', abbr: '4Kgd', annotations: '2-kings', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      morphologyRevision: 4,
      bookNum: 12, chapters: 25, title: { name: '4 Kingdoms', abbr: '4Kgd' },
    },
  }),
  entry({
    work: '015', name: '1 Chronicles', abbr: '1Chr', annotations: '1-chronicles', state: 'staged',
    note: 'Low automatic coverage. Review divergence and versification before final release.',
    reader: {
      bookNum: 13,
      chapters: 29,
      morphologyRevision: 4,
    },
  }),
  entry({ work: '016', name: '2 Chronicles', abbr: '2Chr', annotations: '2-chronicles', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: {
    bookNum: 14,
    chapters: 36,
    morphologyRevision: 4,
  } }),
  entry({
    work: '017', name: '1 Esdras', abbr: '1Esd', annotations: '1-esdras', state: 'staged',
    note: 'Separate work from 2 Esdras. No WLC counterpart.',
    reader: {
      bookNum: 1017,
      chapters: 9,
      title: { name: '1 Esdras', abbr: '1Esd' },
      morphologyRevision: 4,
    },
  }),
  entry({
    work: '018', name: '2 Esdras', abbr: '2Esd', annotations: '2-esdras', state: 'staged',
    note: 'Single Swete work. Map openings separately to Ezra and Nehemiah if offering Hebrew switching.',
    reader: {
      bookNum: 1018,
      chapters: 23,
      title: { name: '2 Esdras', abbr: '2Esd' },
      morphologyRevision: 4,
    },
  }),
  entry({
    work: '019', name: 'Esther', abbr: 'Esth', annotations: 'esther-greek', state: 'staged',
    note: 'Keep the prologue and Greek additions in their native order. Chapter numbers differ from reader indices.',
    reader: {
      bookNum: 17,
      chapters: 11,
      chapterLabels: ['prologue', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
      morphologyRevision: 5,
    },
  }),
  entry({
    work: '020', name: 'Judith', abbr: 'Jdt', annotations: 'judith', state: 'staged', holdback: true,
    note: 'Validation holdback (Greek-only). Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 1020,
      chapters: 16,
      title: { name: 'Judith', abbr: 'Jdt' },
      morphologyRevision: 4,
    },
  }),
  entry({
    work: '021', name: 'Tobit', abbr: 'Tob', annotations: 'tobit', state: 'staged',
    note: 'Check the Vaticanus/Alexandrinus rendition against the separate Sinaiticus text and analyses.',
    reader: {
      bookNum: 1021,
      chapters: 14,
      title: { name: 'Tobit', abbr: 'Tob' },
      morphologyRevision: 4,
    },
  }),
  entry({ work: '023', name: '1 Maccabees', abbr: '1Macc', annotations: '1-maccabees', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: {
    bookNum: 1023,
    chapters: 16,
    title: { name: '1 Maccabees', abbr: '1Macc' },
    morphologyRevision: 4,
  } }),
  entry({
    work: '024', name: '2 Maccabees', abbr: '2Macc', annotations: '2-maccabees', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 1024, chapters: 15, morphologyRevision: 6,
      title: { name: '2 Maccabees', abbr: '2Macc' },
    },
  }),
  entry({
    work: '025', name: '3 Maccabees', abbr: '3Macc', annotations: '3-maccabees', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 1025, chapters: 7, morphologyRevision: 6,
      title: { name: '3 Maccabees', abbr: '3Macc' },
    },
  }),
  entry({
    work: '026', name: '4 Maccabees', abbr: '4Macc', annotations: '4-maccabees', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 1026, chapters: 18, morphologyRevision: 6,
      title: { name: '4 Maccabees', abbr: '4Macc' },
    },
  }),
  entry({
    work: '027', name: 'Psalms', abbr: 'Ps', annotations: 'psalms-lxx',
    state: 'released', brentonCode: 'PSA',
    note: 'Released pilot. Direct reader verses exclude five nested TEI verse elements in the Psalm 3 headings. Preserve Psalm 151.',
    reader: {
      morphologyRevision: 3, 
      bookNum: 19, chapters: 151,
    },
  }),
  entry({
    work: '028', name: 'Odes', abbr: 'Odes', annotations: 'odes',
    state: 'staged',
    note: 'Parser supports Odes IVa/IVb labels and verseless Ode XIV lines. Accessible in reader (partially reviewed).',
    reader: {
      morphologyRevision: 3,
      bookNum: 1028, chapters: 15,
      chapterLabels: ['1', '2', '3', 'iva', 'ivb', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14'],
      title: { name: 'Odes', abbr: 'Odes' },
    },
  }),
  entry({ work: '029', name: 'Proverbs', abbr: 'Prov', annotations: 'proverbs', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: {
      morphologyRevision: 2, bookNum: 20, chapters: 29 } }),
  entry({
    work: '030', editionSuffix: null, name: 'Ecclesiastes', abbr: 'Eccl', annotations: 'ecclesiastes',
    filename: 'tlg0527.tlg030.openlxx-grc1.xml',
    swetePath: 'public/lxx/tlg0527.tlg030.openlxx-grc1.xml',
    state: 'staged',
    note: 'Swete transcription sourced from Open LXX (CC0-1.0, gsb.sqlite). Accessible in reader.',
    reader: {
      morphologyRevision: 2, bookNum: 21, chapters: 12 },
  }),
  entry({ work: '031', name: 'Song of Songs', abbr: 'Song', annotations: 'song-of-solomon', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: {
      morphologyRevision: 2, bookNum: 22, chapters: 8 } }),
  entry({ work: '032', name: 'Job', abbr: 'Job', annotations: 'job-lxx', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: {
      morphologyRevision: 3, bookNum: 18, chapters: 42 } }),
  entry({
    work: '033', name: 'Wisdom of Solomon', abbr: 'Wis', annotations: 'wisdom', state: 'staged',
    note: 'Pinned TEI chapter labels jump from 14 to 16 and end at 20. Verify against the print edition before mapping.',
    reader: {
      morphologyRevision: 2, bookNum: 1033, chapters: 19,
      chapterLabels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '16', '17', '18', '19', '20'],
      title: { name: 'Wisdom of Solomon', abbr: 'Wis' },
    },
  }),
  entry({
    work: '034', editionSuffix: 'grc2', name: 'Sirach', abbr: 'Sir', annotations: 'sirach', state: 'staged',
    note: 'Swete is grc2. The grc1 file is Hart’s Codex 248 transcription.',
    reader: {
      morphologyRevision: 2, bookNum: 1034, chapters: 51, title: { name: 'Sirach', abbr: 'Sir' } },
  }),
  entry({
    work: '035', name: 'Psalms of Solomon', abbr: 'PsSol', annotations: 'psalms-of-solomon', state: 'staged',
    note: 'Low automatic coverage. Review verse segmentation and source differences.',
    reader: {
      morphologyRevision: 2, bookNum: 1035, chapters: 18, title: { name: 'Psalms of Solomon', abbr: 'PsSol' } },
  }),
  entry({
    work: '036', name: 'Hosea', abbr: 'Hos', annotations: 'hosea', state: 'staged',
    note: 'Native chapter identity before adding any Hebrew counterpart map.',
    reader: {
      morphologyRevision: 3, bookNum: 28, chapters: 14 },
  }),
  entry({ work: '037', name: 'Amos', abbr: 'Amos', annotations: 'amos', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: {
      morphologyRevision: 3, bookNum: 30, chapters: 9 } }),
  entry({ work: '038', name: 'Micah', abbr: 'Mic', annotations: 'micah', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: {
      morphologyRevision: 3, bookNum: 33, chapters: 7 } }),
  entry({
    work: '039', name: 'Joel', abbr: 'Joel', annotations: 'joel', state: 'staged',
    note: 'Preserve the three Swete chapter labels. Review the Hebrew chapter boundaries separately.',
    reader: {
      bookNum: 29, chapters: 3, morphologyRevision: 7,
    },
  }),
  entry({ work: '040', name: 'Obadiah', abbr: 'Obad', annotations: 'obadiah', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: {
      morphologyRevision: 1, bookNum: 31, chapters: 1 } }),
  entry({
    work: '041', name: 'Jonah', abbr: 'Jon', annotations: 'jonah',
    state: 'released', brentonCode: 'JON',
    note: 'Released with reviewed morphology, glosses, and WLC chapter switching.',
    reader: {
      bookNum: 32, chapters: 4, morphologyRevision: 5,
    },
  }),
  entry({
    work: '042', name: 'Nahum', abbr: 'Nah', annotations: 'nahum',
    state: 'released', brentonCode: 'NAM',
    note: 'Released with reviewed morphology, glosses, and anchored WLC switching.',
    reader: {
      morphologyRevision: 3,
      bookNum: 34, chapters: 3,
    },
  }),
  entry({
    work: '043', name: 'Habakkuk', abbr: 'Hab', annotations: 'habakkuk',
    state: 'released', brentonCode: 'HAB',
    note: 'Released with reviewed morphology, glosses, and WLC chapter switching.',
    reader: {
      morphologyRevision: 3,
      bookNum: 35, chapters: 3,
    },
  }),
  entry({
    work: '044', name: 'Zephaniah', abbr: 'Zeph', annotations: 'zephaniah',
    state: 'released', brentonCode: 'ZEP',
    note: 'Released with complete morphology and glosses and anchored WLC switching.',
    reader: {
      morphologyRevision: 3,
      bookNum: 36, chapters: 3,
    },
  }),
  entry({
    work: '045', name: 'Haggai', abbr: 'Hag', annotations: 'haggai', state: 'staged', holdback: true,
    note: 'Validation holdback (short prophetic). Check the two unaligned verses and chapter boundaries against WLC.',
    reader: {
      morphologyRevision: 2, bookNum: 37, chapters: 2 },
  }),
  entry({ work: '046', name: 'Zechariah', abbr: 'Zech', annotations: 'zechariah', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: {
    bookNum: 38,
    chapters: 14,
    morphologyRevision: 3,
  } }),
  entry({ work: '047', name: 'Malachi', abbr: 'Mal', annotations: 'malachi', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: {
    bookNum: 39,
    chapters: 4,
    morphologyRevision: 3,
  } }),
  entry({
    work: '048', name: 'Isaiah', abbr: 'Isa', annotations: 'isaiah',
    state: 'staged',
    note: 'Parser handles 32:head as a heading on 32:1. The grc2 file is Ottley’s edition. Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 23,
      chapters: 66,
      morphologyRevision: 4,
    },
  }),
  entry({
    work: '049', name: 'Jeremiah', abbr: 'Jer', annotations: 'jeremiah-lxx',
    state: 'released', brentonCode: 'JER',
    note: 'Released pilot. Retain its displaced oracles and chapter-opening Hebrew mapping.',
    reader: {
      bookNum: 24, chapters: 52, morphologyRevision: 4,
    },
  }),
  entry({
    work: '050', name: 'Baruch', abbr: 'Bar', annotations: 'baruch',
    state: 'released', brentonCode: 'BAR',
    note: 'Released LXX-only work with native chapter and verse labels.',
    reader: {
      morphologyRevision: 3,
      // LXX-only ID: 1000 + Swete CTS work number.
      bookNum: 1050, chapters: 5,
      title: { name: 'Baruch', abbr: 'Bar' },
    },
  }),
  entry({
    work: '051', name: 'Lamentations', abbr: 'Lam', annotations: 'lamentations', state: 'staged',
    note: 'Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 25, chapters: 5, morphologyRevision: 4,
    },
  }),
  entry({
    work: '052', name: 'Letter of Jeremiah', abbr: 'EpJer', annotations: 'letter-of-jeremiah',
    state: 'staged',
    note: 'Parser supports chapterless native references (72 verses + superscription). Accessible in reader (partially reviewed).',
    reader: {
      bookNum: 1052,
      chapters: 1,
      chapterLabels: [''],
      title: { name: 'Letter of Jeremiah', abbr: 'EpJer' },
      morphologyRevision: 3,
    },
  }),
  entry({ work: '053', name: 'Ezekiel', abbr: 'Ezek', annotations: 'ezekiel', state: 'staged', note: 'Accessible in reader (partially reviewed).', reader: {
    bookNum: 26,
    chapters: 48,
    morphologyRevision: 3,
  } }),
  entry({ work: '054', name: 'Susanna (Old Greek)', abbr: 'Sus-OG', annotations: 'susanna', state: 'staged', note: 'Separate Old Greek work.', reader: {
    bookNum: 1054,
    chapters: 1,
    title: { name: 'Susanna (Old Greek)', abbr: 'Sus-OG' },
    morphologyRevision: 4,
  } }),
  entry({ work: '055', name: 'Susanna (Theodotion)', abbr: 'Sus-Th', annotations: 'susanna-theodotion', state: 'staged', note: 'Separate Theodotion work.', reader: {
    bookNum: 1055,
    chapters: 1,
    title: { name: 'Susanna (Theodotion)', abbr: 'Sus-Th' },
    morphologyRevision: 4,
  } }),
  entry({
    work: '056', name: 'Daniel (Old Greek)', abbr: 'Dan-OG', annotations: 'daniel', state: 'staged',
    note: 'Separate Old Greek work.',
    reader: {
      bookNum: 1056, chapters: 12, morphologyRevision: 4,
      title: { name: 'Daniel (Old Greek)', abbr: 'Dan-OG' },
    },
  }),
  entry({
    work: '057', name: 'Daniel (Theodotion)', abbr: 'Dan-Th', annotations: 'daniel-theodotion', state: 'staged',
    note: 'Separate Theodotion work.',
    reader: {
      bookNum: 1057, chapters: 12, morphologyRevision: 4,
      title: { name: 'Daniel (Theodotion)', abbr: 'Dan-Th' },
    },
  }),
  entry({ work: '058', name: 'Bel and the Dragon (Old Greek)', abbr: 'Bel-OG', annotations: 'bel-and-the-dragon', state: 'staged', note: 'Separate Old Greek work.', reader: {
    bookNum: 1058,
    chapters: 1,
    title: { name: 'Bel and the Dragon (Old Greek)', abbr: 'Bel-OG' },
    morphologyRevision: 3,
  } }),
  entry({ work: '059', name: 'Bel and the Dragon (Theodotion)', abbr: 'Bel-Th', annotations: 'bel-and-the-dragon-theodotion', state: 'staged', note: 'Separate Theodotion work.', reader: {
    bookNum: 1059,
    chapters: 1,
    title: { name: 'Bel and the Dragon (Theodotion)', abbr: 'Bel-Th' },
    morphologyRevision: 3,
  } }),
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
    reader: {
      bookNum: 1022,
      chapters: 14,
      title: { name: 'Tobit (Sinaiticus)', abbr: 'Tob-S' },
      morphologyRevision: 3,
    },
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
