import type { ReadingChapter, ReadingVerse } from '@/domain/schema';
import type { BookInfo } from './books';
import { LXX_SOURCE, LXX_WORKS } from './lxxBooks';
import {
  lxxVerseFingerprint, lxxWordParts, normalizeLxxHomoglyphs, type LxxMorphology,
} from './lxxMorphology';
import { lxxTokenSyntax, type LxxSyntax } from './lxxSyntax';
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
    const lower = normalizeLxxHomoglyphs(parts.printed).toLowerCase();
    const display = index === 0 ? lower[0]!.toUpperCase() + lower.slice(1) : lower;
    words[index] = parts.before + display + parts.after;
  }
  return words.join(' ');
}

export function sweteBookInfoFromDocument(
  doc: Document,
  meta: Pick<BookInfo, 'num' | 'name' | 'abbr'>,
): BookInfo {
  const chapterDivs = Array.from(doc.getElementsByTagName('div'))
    .filter((element) => element.getAttribute('subtype') === 'chapter');
  if (chapterDivs.length > 0) {
    const labels = chapterDivs.map((element) => element.getAttribute('n') ?? '');
    const sequential = labels.every((label, index) => label === String(index + 1));
    return {
      testament: 'ot',
      ...meta,
      chapters: chapterDivs.length,
      ...(sequential ? {} : { chapterLabels: labels }),
    };
  }
  const hasDirectVerses = Array.from(doc.getElementsByTagName('div'))
    .some((element) => element.getAttribute('subtype') === 'verse');
  if (!hasDirectVerses) throw new Error(`Incomplete Greek text for ${meta.name}.`);
  return { testament: 'ot', ...meta, chapters: 1, chapterLabels: [''] };
}

export function sweteXmlToChapters(
  xml: string,
  book: BookInfo,
  morphology?: LxxMorphology,
  syntax?: LxxSyntax,
): ReadingChapter[] {
  return sweteDocumentToChapters(parseXml(xml), book, morphology, syntax);
}

export function sweteDocumentToChapters(
  doc: Document,
  book: BookInfo,
  morphology?: LxxMorphology,
  syntax?: LxxSyntax,
): ReadingChapter[] {
  const chapterDivs = Array.from(doc.getElementsByTagName('div'))
    .filter((element) => element.getAttribute('subtype') === 'chapter');
  const chapterless = chapterDivs.length === 0 && book.chapters === 1 && book.chapterLabels?.[0] === '';
  let chapters: Element[];
  if (chapterless) {
    const edition = Array.from(doc.getElementsByTagName('div'))
      .find((element) => element.getAttribute('type') === 'edition' &&
        Array.from(element.childNodes).some((node) => node.nodeType === 1 && (node as Element).getAttribute('subtype') === 'verse'));
    const fallback = edition ?? Array.from(doc.getElementsByTagName('div'))
      .find((element) => Array.from(element.childNodes).some((node) => node.nodeType === 1 && (node as Element).getAttribute('subtype') === 'verse'));
    if (!fallback) throw new Error(`Incomplete Greek text for ${book.name}.`);
    chapters = [fallback];
  } else {
    if (chapterDivs.length !== book.chapters) throw new Error(`Incomplete Greek text for ${book.name}.`);
    chapters = chapterDivs;
  }
  const corrections = LXX_WORKS.find((entry) => entry.bookNum === book.num)?.textCorrections;
  return chapters.map((element, index) => {
    const chapter = index + 1;
    const chapterLabel = book.chapterLabels?.[index] ?? String(chapter);
    if (!chapterless && element.getAttribute('n') !== chapterLabel) {
      throw new Error(`Unexpected Greek chapter order in ${book.name}.`);
    }
    const identity = { testament: 'ot', language: 'grc', book: book.name, bookNum: book.num, chapter } as const;
    const verses: ReadingVerse[] = [];
    let headings: string[] = [];
    const pushVerse = (verseLabel: string, verse: number, text: string) => {
      const verseKey = chapterLabel ? `${chapterLabel}:${verseLabel}` : verseLabel;
      const ref = chapterLabel ? `${book.name} ${chapterLabel}:${verseLabel}` : `${book.name} ${verseLabel}`;
      const [fingerprint, ids] = morphology?.verses[verseKey] ?? [];
      let display = chapter === 1 && verses.length === 0 ? lxxOpeningText(text, book.num) : text;
      const correction = corrections?.[verseKey];
      if (correction) {
        const pairs: readonly (readonly [string, string])[] =
          typeof correction[0] === 'string'
            ? [correction as readonly [string, string]]
            : (correction as readonly (readonly [string, string])[]);
        for (const [source, printed] of pairs) {
          if (!display.includes(source)) throw new Error(`Stale Greek transcription correction at ${ref}.`);
          display = display.replace(source, printed);
        }
      }
      const chunks = display.split(' ');
      const extraSyntax: Record<string, NonNullable<ReadingVerse['lxxExtraSyntax']>[string]> = {};
      const tokens = morphology && ids?.length === chunks.length && fingerprint === lxxVerseFingerprint(text)
        ? chunks.flatMap((chunk, wordIndex) => {
          const entry = morphology.entries[ids[wordIndex]! - 1];
          const parts = lxxWordParts(chunk);
          const tokSyntax = lxxTokenSyntax(syntax, book.num, verseKey, text, chunks.length, wordIndex);
          if (!parts) return [];
          if (!entry) {
            if (tokSyntax) extraSyntax[String(wordIndex + 1)] = tokSyntax;
            return [];
          }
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
            ...(tokSyntax ? { syntax: tokSyntax } : {}),
          }];
        })
        : [];
      if (tokens.length === 0 && syntax) {
        chunks.forEach((chunk, wordIndex) => {
          const parts = lxxWordParts(chunk);
          if (!parts) return;
          const tokSyntax = lxxTokenSyntax(syntax, book.num, verseKey, text, chunks.length, wordIndex);
          if (tokSyntax) extraSyntax[String(wordIndex + 1)] = tokSyntax;
        });
      }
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
        ...(Object.keys(extraSyntax).length ? { lxxExtraSyntax: extraSyntax } : {}),
      });
      headings = [];
    };
    for (const node of Array.from(element.childNodes)) {
      if (node.nodeType !== 1) continue;
      const part = node as Element;
      if (part.localName === 'lg') {
        headings.push(readingText(part));
        continue;
      }
      if (chapterless && part.localName === 'p' && verses.length === 0) {
        const heading = readingText(part);
        if (heading) headings.push(heading);
        continue;
      }
      if (part.getAttribute('subtype') !== 'verse') continue;
      const verseLabel = part.getAttribute('n') ?? '';
      if (verseLabel === 'head') {
        const heading = readingText(part);
        if (heading) headings.push(heading);
        continue;
      }
      const number = /^(\d+)(?:[a-z][a-z0-9]*)?$/iu.exec(verseLabel);
      if (!number || Number(number[1]) < 1) throw new Error(`Invalid verse in ${book.name} ${chapter}.`);
      pushVerse(verseLabel, Number(number[1]), readingText(part));
    }
    if (!verses.length) {
      // Verseless poetic divisions (such as Odes 14) store lines in <lg>/<l>.
      headings = [];
      let lineNumber = 0;
      for (const node of Array.from(element.childNodes)) {
        if (node.nodeType !== 1 || (node as Element).localName !== 'lg') continue;
        for (const line of Array.from((node as Element).getElementsByTagName('l'))) {
          const text = readingText(line);
          if (!text) continue;
          lineNumber++;
          pushVerse(String(lineNumber), lineNumber, text);
        }
      }
    }
    if (!verses.length) throw new Error(`Missing Greek verses for ${book.name} ${chapter}.`);
    return { ...identity, chapterLabel, sourceId: LXX_SOURCE, verses };
  });
}
