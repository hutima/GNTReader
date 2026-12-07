import type { ReadingChapter, ReadingVerse } from '@/domain/schema';
import type { BookInfo } from './books';
import { LXX_SOURCE } from './lxxBooks';
import { parseXml } from './lowfat';

function readingText(element: Element): string {
  // The text of the reading edition excludes editorial notes. Structural
  // line breaks come from verse boundaries; physical page breaks are ignored.
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll('note').forEach((node) => node.remove());
  return (copy.textContent ?? '').replace(/\s+/gu, ' ').trim();
}

export function sweteXmlToChapters(xml: string, book: BookInfo): ReadingChapter[] {
  const chapters = Array.from(parseXml(xml).querySelectorAll('div[subtype="chapter"]'));
  if (chapters.length !== book.chapters) throw new Error(`Incomplete Greek text for ${book.name}.`);
  return chapters.map((element, index) => {
    const chapter = index + 1;
    if (Number(element.getAttribute('n')) !== chapter) {
      throw new Error(`Unexpected Greek chapter order in ${book.name}.`);
    }
    const identity = { testament: 'ot', language: 'grc', book: book.name, bookNum: book.num, chapter } as const;
    const verses: ReadingVerse[] = [];
    let headings: string[] = [];
    for (const part of element.children) {
      if (part.localName === 'lg') {
        headings.push(readingText(part));
        continue;
      }
      if (part.getAttribute('subtype') !== 'verse') continue;
      const verseLabel = part.getAttribute('n') ?? '';
      const number = /^(\d+)[a-z]?$/u.exec(verseLabel);
      if (!number || Number(number[1]) < 1) throw new Error(`Invalid verse in ${book.name} ${chapter}.`);
      const ref = `${book.name} ${chapter}:${verseLabel}`;
      verses.push({
        ...identity,
        id: `${LXX_SOURCE}:${ref}`,
        ref,
        verse: Number(number[1]),
        tokens: [],
        editionText: { label: verseLabel, text: readingText(part), heading: headings.join(' ') },
      });
      headings = [];
    }
    if (!verses.length) throw new Error(`Missing Greek verses for ${book.name} ${chapter}.`);
    return { ...identity, sourceId: LXX_SOURCE, verses };
  });
}
