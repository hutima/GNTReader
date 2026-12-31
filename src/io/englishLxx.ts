import { z } from 'zod';
import type { ReadingChapter, ReadingVerse, Testament } from '@/domain/schema';
import { bookInfo, type BookInfo } from './books';
import type { BsbInterlinear } from './bsbInterlinear';
import { LXX_BOOKS, LXX_WORKS, type OtEdition } from './lxxBooks';
import revision from './englishLxxRevision.json';

/**
 * English for the LXX books that the BSB lacks (scripts/generate/english_lxx.py): the World English Bible Updated,
 * or, where it has no text, a machine translation of the app's Greek. Chapters and verses are numbered as in Swete.
 */
export const ENGLISH_LXX_SOURCE = 'english-lxx';
export type EnglishLxxKind = 'web' | 'machine';

export interface EnglishLxxBook extends BookInfo {
  kind: EnglishLxxKind;
  file: string;
  /** Where the Greek is: Greek Esther shares its LXX number with the Hebrew book, Psalm 151 is a chapter of the Psalms. */
  lxxBook: number;
  lxxChapter?: number;
}

const MACHINE = new Set(['022', '028', '035', '054', '056', '058']);
/** The BSB stays the English of Judges (Alexandrinus) and 2 Esdras. */
const BSB_COVERS = new Set([1008, 1018]);

export const ENGLISH_LXX_BOOKS: readonly EnglishLxxBook[] = LXX_BOOKS.flatMap((book): EnglishLxxBook[] => {
  const file = LXX_WORKS.find((work) => work.bookNum === book.num)!.work;
  if (book.num === 17) return [{ ...book, num: 1019, name: 'Esther (Greek)', abbr: 'Est-Gr', kind: 'web', file, lxxBook: 17 }];
  if (book.num === 19) {
    return [{ ...book, num: 1027, name: 'Psalm 151', abbr: 'Ps151', chapters: 1, chapterLabels: [''], kind: 'web', file: '151', lxxBook: 19, lxxChapter: 151 }];
  }
  if (book.num < 1000 || BSB_COVERS.has(book.num)) return [];
  return [{ ...book, kind: MACHINE.has(file) ? 'machine' : 'web', file, lxxBook: book.num }];
});

export function englishLxxBook(testament: Testament, bookNum: number, edition: OtEdition = 'bsb'): EnglishLxxBook | undefined {
  return testament === 'ot' && edition === 'bsb' ? ENGLISH_LXX_BOOKS.find((book) => book.num === bookNum) : undefined;
}

/** The book shown for a number in any of the three editions. */
export function readerBook(testament: Testament, bookNum: number, edition: OtEdition): BookInfo | undefined {
  if (testament === 'ot' && edition === 'lxx') return LXX_BOOKS.find((book) => book.num === bookNum);
  return englishLxxBook(testament, bookNum, edition) ?? bookInfo(testament, bookNum, edition);
}

/** From a Greek chapter to its own English, if the BSB is not that. */
export function englishOfLxx(bookNum: number, chapter: number): { bookNum: number; chapter: number } | undefined {
  const book = ENGLISH_LXX_BOOKS.find((b) => b.lxxBook === bookNum && (b.lxxChapter ?? chapter) === chapter);
  return book && { bookNum: book.num, chapter: book.lxxChapter ? 1 : chapter };
}

/** From an English chapter here back to its Greek. */
export function lxxOfEnglish(bookNum: number, chapter: number): { bookNum: number; chapter: number } | undefined {
  const book = englishLxxBook('ot', bookNum);
  return book && { bookNum: book.lxxBook, chapter: book.lxxChapter ?? chapter };
}

const PairSchema = z.tuple([z.string(), z.string()]).rest(z.number().int().positive());
const FileSchema = z.object({
  version: z.literal(1),
  source: z.enum(['web', 'machine']),
  chapters: z.array(z.object({
    label: z.string(),
    /** [verse label, text, heading] */
    verses: z.array(z.tuple([z.string(), z.string()]).rest(z.string())).optional(),
    /** Zero-based English word offset, indent and stanza gap from WEB USFM. */
    lines: z.record(z.array(z.tuple([z.number().int().nonnegative(), z.number().int(), z.boolean()]))).optional(),
    /** Machine translation: [verse label, reverse interlinear phrases]; the phrases in order are the text. */
    pairs: z.array(z.tuple([z.string(), z.array(PairSchema)])).optional(),
  })),
});
type EnglishLxxFile = z.infer<typeof FileSchema>;

const files = new Map<string, Promise<EnglishLxxFile>>();

function loadFile(file: string): Promise<EnglishLxxFile> {
  const hit = files.get(file);
  if (hit) return hit;
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const load = (async () => {
    const res = await fetch(`${base.endsWith('/') ? base : `${base}/`}english-lxx/${file}.json?v=${revision}`);
    if (!res.ok) throw new Error(`Could not load the English text (HTTP ${res.status}).`);
    return FileSchema.parse(await res.json());
  })();
  files.set(file, load);
  load.catch(() => files.delete(file)); // retry after a failed load
  return load;
}

export async function loadEnglishLxxChapter(book: EnglishLxxBook, chapter: number): Promise<ReadingChapter> {
  const data = (await loadFile(book.file)).chapters[chapter - 1];
  if (!data) throw new Error(`No English text for ${book.name} ${chapter}.`);
  const identity = { testament: 'ot', language: 'grc', book: book.name, bookNum: book.num, chapter } as const;
  const verses = (data.verses ?? (data.pairs ?? []).map(([label, pairs]): [string, string] =>
    [label, pairs.map(([english]) => english).filter(Boolean).join(' ')])).map(([label, text, heading = '']): ReadingVerse => {
    const ref = `${book.name} ${data.label ? `${data.label}:` : ''}${label}`;
    const starts = data.lines?.[label];
    const words = text.split(' ');
    const lines = starts?.map(([at, indent, gap], i) => ({
      text: words.slice(at, starts[i + 1]?.[0]).join(' '), indent, gap,
    }));
    return { ...identity, id: `${ENGLISH_LXX_SOURCE}:${ref}`, ref, verse: parseInt(label, 10), tokens: [], editionText: { label, text, heading, lines, gapBefore: lines?.[0]?.gap } };
  });
  return { ...identity, sourceId: ENGLISH_LXX_SOURCE, chapterLabel: data.label, verses };
}

/** The same shape as a BSB interlinear, keyed by verse label. A WEB book has no phrases yet, so no chapters. */
export async function loadEnglishLxxInterlinear(book: EnglishLxxBook): Promise<BsbInterlinear> {
  const { chapters } = await loadFile(book.file);
  return {
    version: 2,
    book: book.file,
    chapters: Object.fromEntries(chapters.flatMap(({ pairs }, i) => (pairs ? [[String(i + 1), Object.fromEntries(pairs)]] : []))),
  };
}
