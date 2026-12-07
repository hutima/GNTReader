import { bookInfo, type BookInfo } from './books';

export type OtEdition = 'hebrew' | 'lxx';

const pilot = [
  { bookNum: 1, chapters: 50, work: '001' },
  { bookNum: 19, chapters: 151, work: '027' },
  { bookNum: 24, chapters: 52, work: '049' },
] as const;

export const LXX_BOOKS: BookInfo[] = pilot.map(({ bookNum, chapters }) => ({
  ...bookInfo('ot', bookNum)!,
  chapters,
}));

export const LXX_REVISION = 'eb81494731fd632f582c4b94634127bdbd596b43';
export const LXX_SOURCE = 'first1kgreek-swete-tei';

export function lxxBookUrl(bookNum: number): string {
  const work = pilot.find((entry) => entry.bookNum === bookNum)?.work;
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
  if (bookNum === 1) return { chapter };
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
