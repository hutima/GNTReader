import { z } from 'zod';
import type { ReadingToken, ReadingVerse } from '@/domain/schema';
import { LXX_SOURCE } from './lxxBooks';
import { lxxVerseFingerprint, lxxWordParts } from './lxxMorphology';
import reviewed from './lxxContextGlosses.json';

export const BRENTON_SOURCE_URL = 'https://ebible.org/bible/details.php?id=eng-Brenton';

export const OPEN_LXX_SOURCE_URL = 'https://openlxx.org/data/';

const openLxxBooks = { gen: 'Genesis', ps: 'Psalms', jer: 'Jeremiah' } as const;

const sourceCitation = z.union([
  z.string(),
  z.object({ openLxx: z.string().regex(/^(?:gen|ps|jer)\.\d+\.\d+[a-z0-9]*$/u) }),
]);

const contextRow = z.tuple([
  z.string(),
  z.array(z.tuple([z.number().int().positive(), z.string(), z.string().min(1), sourceCitation])),
]);
const contextGlosses: Partial<Record<string, z.infer<typeof contextRow>>> =
  z.record(contextRow).parse(reviewed);

export function lxxContextTokens(verse: ReadingVerse, display: string): ReadingToken[] {
  const row = contextGlosses[verse.ref];
  if (!row || !verse.editionText || row[0] !== lxxVerseFingerprint(verse.editionText.text)) return [];
  const chunks = display.split(' ');
  return row[1].flatMap(([wordIndex, expected, gloss, citation]) => {
    if (chunks[wordIndex - 1] !== expected) return [];
    const parts = lxxWordParts(expected);
    if (!parts) return [];
    const source = typeof citation === 'string' ? 'brenton' : 'openlxx';
    const sourceReference = typeof citation === 'string' ? citation : citation.openLxx.replace(
      /^(gen|ps|jer)\.(\d+)\./u,
      (_, book: keyof typeof openLxxBooks, chapter: string) => `${openLxxBooks[book]} ${chapter}:`,
    );
    const { testament, language, book, bookNum, chapter, verse: verseNumber } = verse;
    return [{
      testament, language, book, bookNum, chapter, verse: verseNumber, sourceId: LXX_SOURCE,
      wordIndex, id: `${verse.id}!${wordIndex}`, subIndex: 0, surface: parts.word,
      lxxContextGloss: { gloss, source, sourceReference, reference: verse.ref },
      provenance: 'converted' as const,
    }];
  });
}
