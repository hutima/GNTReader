import type { ReadingChapter, ReadingVerse, Testament } from '@/domain/schema';
import type { BookInfo } from './books';
import { lowercaseDivinePronouns, newSentenceState } from './divinePronouns';

/**
 * Berean Standard Bible (BSB) — public domain English translation
 * (https://berean.bible/), fetched on demand per chapter from the public-domain
 * HelloAO Bible API and cached in IndexedDB + the Service Worker runtime cache.
 */

export const BSB_SOURCE_PREFIX = 'berean-standard-bible';

export type BsbSourceId = 'berean-standard-bible-ot' | 'berean-standard-bible-gnt';

export function bsbSourceId(testament: Testament): BsbSourceId {
  return testament === 'ot' ? 'berean-standard-bible-ot' : 'berean-standard-bible-gnt';
}

/** English running text: the BSB, or the English of the other LXX books (englishLxx.ts). */
export function isEnglishSource(sourceId: string): boolean {
  return sourceId.startsWith(BSB_SOURCE_PREFIX) || sourceId.startsWith('english-lxx');
}

const OT_BSB_CODES = [
  'GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS', 'JDG', 'RUT', '1SA', '2SA',
  '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST', 'JOB', 'PSA', 'PRO',
  'ECC', 'SNG', 'ISA', 'JER', 'LAM', 'EZK', 'DAN', 'HOS', 'JOL', 'AMO',
  'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL',
] as const;

const NT_BSB_CODES = [
  'MAT', 'MRK', 'LUK', 'JHN', 'ACT', 'ROM', '1CO', '2CO', 'GAL', 'EPH',
  'PHP', 'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM', 'HEB', 'JAS',
  '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD', 'REV',
] as const;

export function bsbBookCode(testament: Testament, bookNum: number): string | undefined {
  const list = testament === 'ot' ? OT_BSB_CODES : NT_BSB_CODES;
  return list[bookNum - 1];
}

export function bsbChapterUrl(testament: Testament, bookNum: number, chapter: number): string {
  const code = bsbBookCode(testament, bookNum);
  if (!code) throw new Error(`No BSB English mapping for ${testament} book ${bookNum}.`);
  return `https://bible.helloao.org/api/BSB/${code}/${chapter}.json`;
}

interface BsbContentPart {
  text?: string;
  poem?: number;
  descriptive?: boolean;
  paragraph?: string;
  noteId?: number;
  lineBreak?: boolean;
}

interface BsbChapterItem {
  type?: string;
  number?: number;
  content?: Array<string | BsbContentPart>;
}

interface BsbChapterResponse {
  chapter?: {
    number?: number;
    content?: BsbChapterItem[];
  };
}

function flattenContent(parts: Array<string | BsbContentPart> | undefined): string {
  if (!parts) return '';
  const chunks: string[] = [];
  for (const part of parts) {
    if (typeof part === 'string') {
      chunks.push(part);
    } else if (part && typeof part === 'object' && typeof part.text === 'string') {
      chunks.push(part.text);
    }
  }
  return chunks.join(' ').replace(/\s+/gu, ' ').replace(/\s+([.,;:!?’”)])/gu, '$1').trim();
}

type EnglishLine = NonNullable<NonNullable<ReadingVerse['editionText']>['lines']>[number];

/** Poem parts of different indents start separate lines. Two poem parts of the
 * same indent side by side are one line cut by a footnote or a quotation mark.
 * Plain continuations (e.g. Selah) stay with the preceding line. */
function verseLines(parts: Array<string | BsbContentPart> = []): EnglishLine[] | undefined {
  const lines: EnglishLine[] = [];
  let start = true;
  let gap = false;
  let previousPoem: number | undefined;
  for (const part of parts) {
    const item = typeof part === 'string' ? { text: part } : part;
    if (item.lineBreak) {
      start = true;
      gap ||= Boolean(item.paragraph);
    }
    if (!item.text?.trim()) continue;
    const last = lines[lines.length - 1];
    const newPoemLine = item.poem && item.poem !== previousPoem && /\p{L}/u.test(item.text);
    if (start || newPoemLine || item.descriptive || last?.title || !last) {
      lines.push({
        text: flattenContent([item]),
        ...(item.poem && { indent: item.poem }),
        ...(item.descriptive && { title: true }),
        ...(gap && lines.length && { gap: true }),
      });
    } else {
      last.text = flattenContent([last.text, item]);
    }
    start = gap = false;
    previousPoem = item.poem;
  }
  return lines.length > 1 || lines[0]?.indent || lines[0]?.title ? lines : undefined;
}

/** Divine pronouns in lowercase (divinePronouns.ts). Section headings are in title case and stay as they are. */
export function restyleBsbChapter(chapter: ReadingChapter): ReadingChapter {
  const state = newSentenceState();
  return {
    ...chapter,
    verses: chapter.verses.map((verse) => {
      if (!verse.editionText) return verse;
      const { text, lines } = verse.editionText;
      const linesOut = lines && lowercaseDivinePronouns(lines.map((line) => line.text), { ...state, parentheses: [...state.parentheses] });
      const [textOut] = lowercaseDivinePronouns([text], state);
      return {
        ...verse,
        editionText: {
          ...verse.editionText,
          text: textOut!,
          ...(lines && { lines: lines.map((line, i) => ({ ...line, text: linesOut![i]! })) }),
        },
      };
    }),
  };
}

export function bsbJsonToChapter(
  raw: BsbChapterResponse,
  book: BookInfo,
  chapter: number,
): ReadingChapter {
  const items = raw.chapter?.content;
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error(`Incomplete BSB text for ${book.name} ${chapter}.`);
  }
  const sourceId = bsbSourceId(book.testament);
  const language = book.testament === 'ot' ? 'hbo' : 'grc';
  const verses: ReadingVerse[] = [];
  let gapBefore = false;
  let pendingHeadings: string[] = [];

  for (const item of items) {
    if (item.type === 'line_break') {
      gapBefore = verses.length > 0;
      continue;
    }
    if (item.type === 'heading' || item.type === 'hebrew_subtitle') {
      const h = flattenContent(item.content);
      if (h) pendingHeadings.push(h);
      continue;
    }
    if (item.type !== 'verse' || typeof item.number !== 'number') continue;
    const text = flattenContent(item.content);
    if (!text) continue;
    const ref = `${book.name} ${chapter}:${item.number}`;
    const lines = verseLines(item.content);
    verses.push({
      id: `${sourceId}:${ref}`,
      testament: book.testament,
      language,
      book: book.name,
      bookNum: book.num,
      chapter,
      verse: item.number,
      ref,
      tokens: [],
      editionText: {
        label: String(item.number),
        text,
        ...(lines && { lines }),
        ...(gapBefore && { gapBefore }),
        heading: pendingHeadings.join(' — '),
      },
    });
    gapBefore = false;
    pendingHeadings = [];
  }
  if (!verses.length) {
    throw new Error(`Missing BSB verses for ${book.name} ${chapter}.`);
  }
  return restyleBsbChapter({
    sourceId,
    testament: book.testament,
    language,
    book: book.name,
    bookNum: book.num,
    chapter,
    verses,
  });
}
