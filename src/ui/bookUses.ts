export interface Passage { label: string; chapter: number; verse: number | string }
export interface BookUse { num: number; name: string; count: number; passages: Passage[] }

/** Verses shown for a book; the search finds the rest, so the data holds no more than these. */
export const EXAMPLES = 3;

const byPlace = (a: Passage, b: Passage) => a.chapter - b.chapter ||
  String(a.verse).localeCompare(String(b.verse), 'en', { numeric: true });

/** Adds up the uses of each book over the spellings and parts of speech of one word. */
export function bookUses(books: readonly { num: number; name: string }[], uses: Iterable<[num: number | undefined, count: number, passages: Passage[]]>): BookUse[] {
  const found = new Map<number, BookUse>(books.map(({ num, name }) => [num, { num, name, count: 0, passages: [] }]));
  for (const [num, count, passages] of uses) {
    const book = num === undefined ? undefined : found.get(num);
    if (!book) continue;
    book.count += count;
    for (const passage of passages) if (!book.passages.some(known => known.label === passage.label)) book.passages.push(passage);
  }
  return [...found.values()].filter(book => book.count > 0)
    .map(book => ({ ...book, passages: book.passages.sort(byPlace).slice(0, EXAMPLES) }));
}

export const passagesOf = (verses: readonly (readonly [chapter: number, verse: number])[]): Passage[] =>
  verses.map(([chapter, verse]) => ({ chapter, verse, label: `${chapter}:${verse}` }));

/** How the word windows name and search each text. */
export const CORPORA = {
  lxx: { title: 'Old Testament (LXX)', name: 'Old Testament', whole: 'all-ot', testament: 'ot', edition: 'lxx' },
  gnt: { title: 'New Testament', name: 'New Testament', whole: 'all-nt', testament: 'gnt', edition: 'hebrew' },
  hbo: { title: 'Old Testament (Hebrew)', name: 'Old Testament', whole: 'all-hbo', testament: 'ot', edition: 'hebrew' },
} as const;
