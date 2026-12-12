import type { ReadingChapter, ReadingVerse } from '@/domain/schema';
import type { BookInfo } from './books';
import { LXX_SOURCE, LXX_WORKS } from './lxxBooks';
import {
  lxxVerseFingerprint, lxxWordParts, type LxxMorphology,
} from './lxxMorphology';
import { parseXml } from './lowfat';

function readingText(element: Element): string {
  // The text of the reading edition excludes editorial notes. Structural
  // line breaks come from verse boundaries; physical page breaks are ignored.
  const copy = element.cloneNode(true) as Element;
  for (const note of Array.from(copy.getElementsByTagName('note'))) note.parentNode?.removeChild(note);
  return (copy.textContent ?? '').replace(/\s+/gu, ' ').trim();
}

export function lxxOpeningText(text: string, bookNum: number): string {
  const typography = LXX_WORKS.find((entry) => entry.bookNum === bookNum)?.openingTypography;
  if (typography && (text === typography.source || text.startsWith(`${typography.source} `))) {
    return typography.display + text.slice(typography.source.length);
  }
  const words = text.split(' ');
  for (let index = 0; index < words.length; index++) {
    const parts = lxxWordParts(words[index]!);
    if (!parts || parts.word.length < 2 || parts.word !== parts.word.toUpperCase()) break;
    const lower = parts.printed.toLowerCase();
    const display = index === 0 ? lower[0]!.toUpperCase() + lower.slice(1) : lower;
    words[index] = parts.before + display + parts.after;
  }
  return words.join(' ');
}

export function sweteXmlToChapters(xml: string, book: BookInfo, morphology?: LxxMorphology): ReadingChapter[] {
  return sweteDocumentToChapters(parseXml(xml), book, morphology);
}

export function sweteDocumentToChapters(doc: Document, book: BookInfo, morphology?: LxxMorphology): ReadingChapter[] {
  const chapters = Array.from(doc.getElementsByTagName('div'))
    .filter((element) => element.getAttribute('subtype') === 'chapter');
  if (chapters.length !== book.chapters) throw new Error(`Incomplete Greek text for ${book.name}.`);
  const corrections = LXX_WORKS.find((entry) => entry.bookNum === book.num)?.textCorrections;
  return chapters.map((element, index) => {
    const chapter = index + 1;
    const chapterLabel = book.chapterLabels?.[index] ?? String(chapter);
    if (element.getAttribute('n') !== chapterLabel) {
      throw new Error(`Unexpected Greek chapter order in ${book.name}.`);
    }
    const identity = { testament: 'ot', language: 'grc', book: book.name, bookNum: book.num, chapter } as const;
    const verses: ReadingVerse[] = [];
    let headings: string[] = [];
    for (const node of Array.from(element.childNodes)) {
      if (node.nodeType !== 1) continue;
      const part = node as Element;
      if (part.localName === 'lg') {
        headings.push(readingText(part));
        continue;
      }
      if (part.getAttribute('subtype') !== 'verse') continue;
      const verseLabel = part.getAttribute('n') ?? '';
      const number = /^(\d+)(?:[a-z][a-z0-9]*)?$/iu.exec(verseLabel);
      if (!number || Number(number[1]) < 1) throw new Error(`Invalid verse in ${book.name} ${chapter}.`);
      const ref = `${book.name} ${chapterLabel}:${verseLabel}`;
      const verse = Number(number[1]);
      const text = readingText(part);
      const [fingerprint, ids] = morphology?.verses[`${chapterLabel}:${verseLabel}`] ?? [];
      let display = chapter === 1 && verses.length === 0 ? lxxOpeningText(text, book.num) : text;
      const correction = corrections?.[`${chapterLabel}:${verseLabel}`];
      if (correction) {
        const [source, printed] = correction;
        if (!display.includes(source)) throw new Error(`Stale Greek transcription correction at ${ref}.`);
        display = display.replace(source, printed);
      }
      const chunks = display.split(' ');
      const tokens = morphology && ids?.length === chunks.length && fingerprint === lxxVerseFingerprint(text)
        ? chunks.flatMap((chunk, wordIndex) => {
          const entry = morphology.entries[ids[wordIndex]! - 1];
          const parts = lxxWordParts(chunk);
          if (!entry || !parts) return [];
          const [lemma, parsing, pos, confidence] = entry;
          return [{
            ...identity,
            id: `${LXX_SOURCE}:${ref}!${wordIndex + 1}`,
            sourceId: LXX_SOURCE,
            verse,
            wordIndex: wordIndex + 1,
            subIndex: 0,
            surface: parts.word,
            lemma,
            pos,
            provenance: 'converted' as const,
            lxxAnnotation: { parsing, confidence, verseLabel, chapterLabel },
          }];
        })
        : [];
      verses.push({
        ...identity,
        id: `${LXX_SOURCE}:${ref}`,
        ref,
        verse,
        tokens,
        editionText: {
          label: verseLabel, text, heading: headings.join(' '),
          ...(display === text ? {} : { display }),
        },
      });
      headings = [];
    }
    if (!verses.length) throw new Error(`Missing Greek verses for ${book.name} ${chapter}.`);
    return { ...identity, chapterLabel, sourceId: LXX_SOURCE, verses };
  });
}
