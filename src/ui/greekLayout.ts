import type { ReadingVerse } from '@/domain/schema';
import { LXX_SOURCE, LXX_WORKS } from '@/io/lxxBooks';
import layout from './greek-layout.json';

/** Written by scripts/generate/lxx_layout.py: "1 5 9" = words that start a line, "p" first = the verse opens a paragraph. */
const lxx: Readonly<Partial<Record<string, Readonly<Partial<Record<string, string>>>>>> = layout.lxx;
const nt = new Map(Object.entries(layout.nt).map(([book, verses]) => [book, new Set(verses.split(' '))]));
const workOfBook = new Map(LXX_WORKS.map(({ bookNum, work }) => [bookNum, work]));

function lxxEntry(verse: ReadingVerse): string | undefined {
  if (!verse.id.startsWith(`${LXX_SOURCE}:`)) return undefined;
  return lxx[workOfBook.get(verse.bookNum) ?? '']?.[verse.ref.slice(verse.book.length + 1)];
}

/** Word numbers that start a printed line of poetry in the LXX; empty for prose. */
export function lxxLines(verse: ReadingVerse): number[] {
  const entry = lxxEntry(verse);
  return entry ? entry.split(' ').filter((part) => part !== 'p').map(Number) : [];
}

/** What separates a Greek verse from the one before it in the chapter. */
export function greekBreak(previous: ReadingVerse | undefined, verse: ReadingVerse): 'line' | 'paragraph' | undefined {
  if (!previous || verse.language !== 'grc') return undefined;
  if (lxxEntry(verse)?.startsWith('p')) return 'paragraph';
  if (lxxLines(verse)[0] === 1 || lxxLines(previous).length > 0) return 'line';
  const [book, place] = verse.tokens[0]?.sourceRef?.split(/[ !]/u) ?? [];
  return book && place && nt.get(book)?.has(place) ? 'paragraph' : undefined;
}
