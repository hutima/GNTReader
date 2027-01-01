/**
 * Textual variant notes of the Greek New Testament: one file per book, made by
 * scripts/generate/sbl-variants.py from the SBLGNT apparatus (CC BY 4.0).
 */

/** The word the letter follows, the noted text, its editions, and each other reading with its editions. */
export type VariantNote = [word: number, text: string, editions: string, readings: [reading: string, editions: string][]];

/** Notes by "chapter:verse", each verse's in the order of its words. */
export type BookVariants = Record<string, VariantNote[]>;

const books = new Map<number, Promise<BookVariants | undefined>>();

/** Never rejects: without its file a book is read without notes, and asked for again next time. */
export function loadVariants(bookNum: number): Promise<BookVariants | undefined> {
  let book = books.get(bookNum);
  if (!book) {
    const base = import.meta.env.BASE_URL ?? '/';
    const url = `${base.endsWith('/') ? base : `${base}/`}variants/${String(bookNum).padStart(2, '0')}.json?v=1`;
    book = (async () => {
      try {
        const res = await fetch(url);
        if (res.ok) return (await res.json()) as BookVariants;
      } catch {
        // Offline, or not a notes file.
      }
      books.delete(bookNum);
      return undefined;
    })();
    books.set(bookNum, book);
  }
  return book;
}
