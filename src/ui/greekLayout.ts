import type { ReadingVerse } from '@/domain/schema';
import { LXX_SOURCE, LXX_WORKS } from '@/io/lxxBooks';
import { isEnglishSource } from '@/io/bsb';
import layout from './greek-layout.json';

/**
 * Written by scripts/generate/lxx_layout.py: "1 5 9" = words that start a line; before them "p" = the verse opens a
 * paragraph, "g" = a psalm stanza gap, "t" = the verse is a psalm title, "t7" = its title ends before word 7.
 */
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
  return entry ? entry.split(' ').filter((part) => /^\d+$/u.test(part)).map(Number) : [];
}

/** How many of the verse's first words are a psalm title: 0 for none, Infinity for the whole verse. */
export function lxxTitleWords(verse: ReadingVerse): number {
  const title = lxxEntry(verse)?.split(' ').find((part) => part.startsWith('t'));
  if (!title) return 0;
  return title === 't' ? Infinity : Number(title.slice(1)) - 1;
}

/** Psalms, Psalm 151, Odes and Psalms of Solomon: in English each verse starts a line. */
export const ENGLISH_PSALMS = new Set([19, 1027, 1028, 1035]);

/** What separates a Greek or English verse from the one before it in the chapter. */
export function greekBreak(previous: ReadingVerse | undefined, verse: ReadingVerse): 'line' | 'paragraph' | undefined {
  if (!previous) return undefined;
  if (isEnglishSource(verse.id)) {
    if (verse.editionText?.gapBefore) return 'paragraph';
    const first = verse.editionText?.lines?.[0];
    const prev = previous.editionText?.lines;
    if (first?.indent || first?.title || prev?.[prev.length - 1]?.indent || ENGLISH_PSALMS.has(verse.bookNum)) return 'line';
    return undefined;
  }
  if (verse.language !== 'grc') return undefined;
  if (/^[pg]/u.test(lxxEntry(verse) ?? '')) return 'paragraph';
  if (lxxLines(verse)[0] === 1 || lxxLines(previous).length > 0) return 'line';
  const [book, place] = verse.tokens[0]?.sourceRef?.split(/[ !]/u) ?? [];
  return book && place && nt.get(book)?.has(place) ? 'paragraph' : undefined;
}

/** Jeremiah in Swete: the verse (Swete's numbers) that follows a gap, and the verses the Greek does not have there. */
const jeremiahGaps: Readonly<Partial<Record<string, string>>> = {
  '2:2': '1', '7:2': '1', '7:28': '27', '8:13': '11–12', '10:9': '6–8', '10:11': '10', '11:8': '7', '17:5': '1–4',
  '26:27': '26', '28:49': '45–48', '36:21': '16–20', '37:12': '10–11', '37:16': '15', '37:23': '22', '46:14': '4–13',
  '52:4': '2–3', '52:16': '15', '52:31': '28–30',
};

/** A note for the place where verses are missing because the Hebrew Jeremiah is longer. */
export function missingVersesNote(verse: ReadingVerse): string | undefined {
  if (!verse.id.startsWith(`${LXX_SOURCE}:`) || workOfBook.get(verse.bookNum) !== '049') return undefined;
  const place = verse.ref.slice(verse.book.length + 1);
  // Swete's footnote: Sinaiticus, Alexandrinus and Marchalianus have these two; Vaticanus skips them.
  if (place === '23:32') return "[Verses 30–31: not in Swete's main manuscript (Vaticanus); other Greek manuscripts have them]";
  const gap = jeremiahGaps[place];
  return gap && `[${gap.includes('–') ? 'Verses' : 'Verse'} ${gap}: Hebrew version of Jeremiah is longer than Greek]`;
}
