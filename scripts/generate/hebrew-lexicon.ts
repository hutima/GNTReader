/**
 * Where each Hebrew Strong's number stands in the OT: for every book its count and first three
 * verses, for the word window (`public/wordstudy/hebrew-lexicon-v1.json`). MACULA's letter suffixes
 * (`0871a`) are dropped, because the lexicon has one entry for each bare number.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import { OT_BOOKS, otChapterFile } from '../../src/io/books';
import { bareHebrewStrong } from '../../src/io/strongs';
import { lowfatWordEntries, parseLowfatRef } from '../../src/io/lowfat';
import { fetchPinned, REPO_ROOT } from './harness';

type Books = Record<string, [count: number, verses: [number, number][]]>;

const files = OT_BOOKS.flatMap((book) =>
  Array.from({ length: book.chapters }, (_, i) => ({ book, path: `WLC/lowfat/${otChapterFile(book, i + 1)}` })));
const local: string[] = new Array<string>(files.length);
let next = 0;
await Promise.all(Array.from({ length: 16 }, async () => {
  for (let i = next++; i < files.length; i = next++) local[i] = await fetchPinned('macula-hebrew', files[i]!.path);
}));

const lexicon: Record<string, Books> = {};
files.forEach(({ book }, i) => {
  const document = new DOMParser().parseFromString(readFileSync(local[i]!, 'utf8'), 'application/xml');
  for (const [, word] of lowfatWordEntries(document as unknown as Document)) {
    const ref = parseLowfatRef(word.getAttribute('ref'));
    const strong = bareHebrewStrong(word.getAttribute('strongnumberx') ?? '');
    if (!ref || !strong || !word.textContent?.trim()) continue;
    const use = ((lexicon[strong] ??= {})[book.num] ??= [0, []]);
    use[0]++;
    if (use[1].length < 3 && !use[1].some(([c, v]) => c === ref.chapter && v === ref.verse)) use[1].push([ref.chapter, ref.verse]);
  }
});

const json = '{\n' + Object.entries(lexicon).map(([strong, books]) => `"${strong}":${JSON.stringify(books)}`).join(',\n') + '\n}\n';
writeFileSync(join(REPO_ROOT, 'public/wordstudy/hebrew-lexicon-v1.json'), json);
writeFileSync(join(REPO_ROOT, 'src/io/hebrewLexiconRevision.json'),
  JSON.stringify(createHash('sha256').update(json).digest('hex').slice(0, 16)) + '\n');
console.log('Hebrew lexicon', Object.keys(lexicon).length, 'numbers', json.length, 'bytes');
