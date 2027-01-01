import { GNT_BOOKS } from '@/io/books';
import type { GreekHeadword } from '@/io/greekHeadwords';
import { LXX_BOOKS, LXX_WORKS } from '@/io/lxxBooks';
import type { SearchQuery } from '@/search/morphology';
import { bookUses, passagesOf, type Passage } from './bookUses';

export const lxxUses = (entry: GreekHeadword) => bookUses(LXX_BOOKS, entry.lxx.flatMap(([, , , , works]) =>
  Object.entries(works).map(([work, [count, refs]]): [number | undefined, number, Passage[]] => [
    LXX_WORKS.find(item => item.work === work)?.bookNum, count,
    refs.map(([chapter, chapterLabel, verse]) => ({ chapter, verse, label: chapterLabel ? `${chapterLabel}:${verse}` : verse })),
  ])));

export const ntUses = (entry: GreekHeadword) => bookUses(GNT_BOOKS, entry.nt.flatMap(([, books]) =>
  Object.entries(books).map(([num, [count, refs]]): [number, number, Passage[]] => [Number(num), count, passagesOf(refs)])));

/** Finds every use of these words together. */
export const greekQuery = (text: string, entries: readonly GreekHeadword[]): SearchQuery => ({
  text, field: 'lemma',
  lexemes: entries.flatMap(entry => [...entry.lxx.map(([id]) => id), ...entry.nt.flatMap(([, , , ids]) => ids)]),
  lexemeBooks: [...new Set(entries.flatMap(entry =>
    [...lxxUses(entry).map(({ num }) => `lxx:${num}`), ...ntUses(entry).map(({ num }) => `gnt:${num}`)]))],
});
