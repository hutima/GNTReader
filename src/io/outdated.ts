import { booksOf } from '@/io/books';
import { CORPUS_MEGABYTES, type Corpus } from '@/io/download';
import { LXX_BOOKS, LXX_SOURCE } from '@/io/lxxBooks';
import { chapterKey } from '@/io/sources';
import { getCachedChapter, getCachedKeys } from '@/persistence/db';

/** Chapters to fetch again, by corpus and book. */
export type OutdatedChapters = Record<Corpus, Map<number, number[]>>;

export interface OutdatedBooks {
  chapters: OutdatedChapters;
  /** How many books; a book saved in Hebrew and in Greek counts twice. */
  books: number;
  /** Estimated download for them, in whole megabytes. */
  megabytes: number;
}

const SAVED: [Corpus, string][] = [
  ['gnt', 'macula-greek-sblgnt-lowfat'],
  ['hbo', 'macula-hebrew-wlc-lowfat'],
  ['lxx', LXX_SOURCE],
];

const currentKey = (corpus: Corpus, book: number, chapter: number) =>
  chapterKey(corpus === 'gnt' ? 'gnt' : 'ot', book, chapter, corpus === 'lxx' ? 'lxx' : 'hebrew');

/**
 * Books that an older version of the app saved and this one has not read again. The old
 * copies stay under their old keys, for reading offline; Greek books are one file each.
 */
export async function outdatedBooks(): Promise<OutdatedBooks> {
  const keys = await getCachedKeys();
  const saved: OutdatedChapters = { gnt: new Map(), hbo: new Map(), lxx: new Map() };
  for (const key of keys) {
    const match = /^(.+)\/(\d+)\/(\d+)$/.exec(String(key));
    const corpus = match && SAVED.find(([, source]) => match[1] === source || match[1]!.startsWith(`${source}-`))?.[0];
    if (!match || !corpus) continue;
    const book = Number(match[2]);
    saved[corpus].set(book, [...new Set([...(saved[corpus].get(book) ?? []), Number(match[3])])]);
  }

  const chapters: OutdatedChapters = { gnt: new Map(), hbo: new Map(), lxx: new Map() };
  let books = 0;
  let megabytes = 0;
  for (const [corpus] of SAVED) {
    const all = corpus === 'lxx' ? LXX_BOOKS : booksOf(corpus === 'gnt' ? 'gnt' : 'ot');
    let count = 0;
    for (const book of all) {
      const old = saved[corpus].get(book.num)?.filter((chapter) => chapter <= book.chapters);
      if (!old?.length) continue;
      let again = old.filter((chapter) => !keys.has(currentKey(corpus, book.num, chapter)));
      // The key of an LXX chapter stays when its files change; the stamp in it tells.
      if (corpus === 'lxx' && !again.length && !await getCachedChapter(currentKey(corpus, book.num, old[0]!))) again = old;
      if (!again.length) continue;
      chapters[corpus].set(book.num, again.sort((a, b) => a - b));
      books++;
      count += corpus === 'hbo' ? again.length : book.chapters;
    }
    megabytes += CORPUS_MEGABYTES[corpus] * count / all.reduce((sum, book) => sum + book.chapters, 0);
  }
  return { chapters, books, megabytes: Math.max(1, Math.round(megabytes)) };
}
