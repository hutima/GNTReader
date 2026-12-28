import { bookInfo, type BookInfo } from './books';
import {
  LXX_MANIFEST, LXX_REVISION, lxxSweteFilename, lxxSweteRawUrl, lxxSweteRepoPath,
  type LxxEditionSuffix, type LxxReaderConfig,
} from './lxxManifest';

export { LXX_MANIFEST, LXX_REVISION, lxxSweteFilename, lxxSweteRawUrl, lxxSweteRepoPath };
export type { LxxEditionSuffix };

export type OtEdition = 'hebrew' | 'lxx';

export interface LxxWork extends LxxReaderConfig {
  /** Stable manifest ID (e.g. `swete:001`). */
  id: string;
  /** First1KGreek CTS work number, independent of the reader's book number. */
  work: string;
  /** Pinned Swete TEI edition suffix (`grc1` or `grc2`), or null for bundled CC0 Open LXX XML. */
  editionSuffix: LxxEditionSuffix | null;
  /** Exact TEI XML filename. */
  filename: string;
  /** Path inside OpenGreekAndLatin/First1KGreek or local `public/lxx/...`. */
  swetePath: string;
  /** Whether this work is fully reviewed ('released') or accessible in partial form ('staged'). */
  state: 'released' | 'staged';
  annotations?: string;
  brentonCode?: string;
}

export const LXX_WORKS: readonly LxxWork[] = LXX_MANIFEST.flatMap((item): LxxWork[] => {
  if ((item.state !== 'released' && item.state !== 'staged') ||
      !item.reader || !item.work || !item.filename || !item.swetePath) {
    return [];
  }
  return [{
    ...item.reader,
    id: item.id,
    work: item.work,
    editionSuffix: item.editionSuffix,
    filename: item.filename,
    swetePath: item.swetePath,
    state: item.state,
    ...(item.annotations ? { annotations: item.annotations } : {}),
    ...(item.brentonCode ? { brentonCode: item.brentonCode } : {}),
  }];
});

export const LXX_BOOKS: BookInfo[] = LXX_WORKS.map(({ bookNum, chapters, chapterLabels, title }) => {
  const names = title ?? bookInfo('ot', bookNum);
  if (!names) throw new Error(`Missing Septuagint book title for ${bookNum}`);
  if (chapterLabels && (chapterLabels.length !== chapters || new Set(chapterLabels).size !== chapters)) {
    throw new Error(`Invalid chapter labels for ${names.name}`);
  }
  return { testament: 'ot', num: bookNum, chapters, chapterLabels, name: names.name, abbr: names.abbr };
});

export const LXX_SOURCE = 'first1kgreek-swete-tei';
// Invalidate normalized chapters and morphology responses produced before
// the current alignment rules. Keep the old keys for offline readers.
export const LXX_TOKENIZATION_REVISION = 'gloss-review-3';
export const LXX_CACHE_SOURCE = `${LXX_SOURCE}-v2`;

export function lxxBookUrl(bookNum: number): string {
  const entry = LXX_WORKS.find((item) => item.bookNum === bookNum);
  if (!entry) throw new Error('This book is not yet available in Greek.');
  if (entry.swetePath.startsWith('public/')) return `/${entry.swetePath.slice('public/'.length)}`;
  return lxxSweteRawUrl(entry.work, entry.editionSuffix ?? 'grc1', LXX_REVISION);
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
