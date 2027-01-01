/**
 * Where each Hebrew Strong's number stands in the OT: for every book its count and first three
 * verses, for the word window (`public/wordstudy/hebrew-lexicon-v1.json`). MACULA's letters are
 * dropped (`1254a`), because the dictionary has one entry for each number. Its own numbers for the article, prefixes and
 * endings (`0001b`) are not counted; `src/io/hebrewNumbersWithoutEntry.json` lists them.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import { OT_BOOKS, otChapterFile } from '../../src/io/books';
import { hebrewEntryOf, isGrammaticalPart, normalizeStrong } from '../../src/io/strongs';
import { hboPosOf, lowfatWordEntries, parseLowfatRef } from '../../src/io/lowfat';
import { fetchPinned, REPO_ROOT } from './harness';

type Books = Record<string, [count: number, verses: [number, number][]]>;

const files = OT_BOOKS.flatMap((book) =>
  Array.from({ length: book.chapters }, (_, i) => ({ book, path: `WLC/lowfat/${otChapterFile(book, i + 1)}` })));
const local: string[] = new Array<string>(files.length);
let next = 0;
await Promise.all(Array.from({ length: 16 }, async () => {
  for (let i = next++; i < files.length; i = next++) local[i] = await fetchPinned('macula-hebrew', files[i]!.path);
}));

/** Lebo(-hamath), not H3820 "heart"; "the great ones", not Hegai; "sufficiency", not Shiphi. */
const OTHER_WORDS = ['1896b', '3820b', '8230b'];

const uses = files.flatMap(({ book }, i) => {
  const document = new DOMParser().parseFromString(readFileSync(local[i]!, 'utf8'), 'application/xml');
  return lowfatWordEntries(document as unknown as Document).flatMap(([, word]) => {
    const ref = parseLowfatRef(word.getAttribute('ref'));
    const strong = word.getAttribute('strongnumberx') ?? '';
    return ref && strong && word.textContent?.trim() ? [{ book, ref, strong, pos: hboPosOf(word) }] : [];
  });
});
const words = new Set(uses.filter((use) => !isGrammaticalPart(use)).map(({ strong }) => normalizeStrong(strong)));
const withoutEntry = new Set([...OTHER_WORDS, ...uses.filter(isGrammaticalPart).map(({ strong }) => normalizeStrong(strong)).filter((number) => !words.has(number))]
  .sort((a, b) => parseInt(a) - parseInt(b) || a.localeCompare(b)));
writeFileSync(join(REPO_ROOT, 'src/io/hebrewNumbersWithoutEntry.json'), JSON.stringify([...withoutEntry]) + '\n');

const lexicon: Record<string, Books> = {};
for (const { book, ref, ...word } of uses) {
  const strong = hebrewEntryOf(word, withoutEntry);
  if (!strong) continue;
  const use = ((lexicon[strong] ??= {})[book.num] ??= [0, []]);
  use[0]++;
  if (use[1].length < 3 && !use[1].some(([c, v]) => c === ref.chapter && v === ref.verse)) use[1].push([ref.chapter, ref.verse]);
}

const json = '{\n' + Object.entries(lexicon).map(([strong, books]) => `"${strong}":${JSON.stringify(books)}`).join(',\n') + '\n}\n';
writeFileSync(join(REPO_ROOT, 'public/wordstudy/hebrew-lexicon-v1.json'), json);
writeFileSync(join(REPO_ROOT, 'src/io/hebrewLexiconRevision.json'),
  JSON.stringify(createHash('sha256').update(json).digest('hex').slice(0, 16)) + '\n');
console.log('Hebrew lexicon', Object.keys(lexicon).length, 'numbers', json.length, 'bytes');
