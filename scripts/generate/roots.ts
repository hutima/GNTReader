/** Writes the root families of both languages for the word window: `public/wordstudy/roots-v1.json`. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { GreekLexiconEntry } from '../../src/io/greekLexicon';
import { groupHeadwords } from '../../src/io/greekHeadwords';
import { greekRoots, type Derivation, type RootReview } from './greek-roots';
import { hebrewFamilies } from './hebrew-roots';
import { fetchPinned, REPO_ROOT } from './harness';
import { closeness, closePairs, ideas, translatedAlike, type Meaning } from './meanings';
import { OT_BOOKS, otChapterFile } from '../../src/io/books';
import { hboPosOf } from '../../src/io/lowfat';
import { hebrewEntryOf } from '../../src/io/strongs';

const json = <T>(path: string) => JSON.parse(readFileSync(join(REPO_ROOT, path), 'utf8')) as T;
type Shard = Record<string, [string, GreekLexiconEntry['nt'], GreekLexiconEntry['lxx'], string]>;
const entries = (['shared', 'nt', 'lxx'] as const).flatMap((kind) =>
  Object.entries(json<Shard>(`public/wordstudy/greek-lexicon-v1-${kind}.json`))
    .map(([id, [lemma, nt, lxx, gloss]]): GreekLexiconEntry => ({ id, kind, lemma, nt, lxx, gloss, headwords: [lemma] })));

const greek = new Map<string, string[]>();
const rows = groupHeadwords(entries);
const placed = greekRoots(rows, json<{ strongs: Record<string, Derivation> }>('public/wordstudy/gnt.json').strongs,
  json<RootReview>('scripts/generate/greek-roots-review.json'));
for (const [row, { roots }] of placed) for (const root of roots) greek.set(root, [...(greek.get(root) ?? []), row.id]);

const [index, strongs] = await Promise.all(['LexicalIndex.xml', 'HebrewStrong.xml'].map(async (file) =>
  readFileSync(await fetchPinned('hebrew-lexicon', file), 'utf8')));
const hebrew = hebrewFamilies(index!, strongs!, new Set(Object.keys(json<object>('public/wordstudy/hebrew-lexicon-v1.json'))));

// Meanings: the app's glosses, then Strong's and its KJV words, and for Hebrew the lexical index.
type Strongs = Record<string, { g?: string; k?: string }>;
const greekStrongs = json<Strongs>('public/lexicon/strongs-greek.json');
const greekMeanings = new Map(rows.map((row): [string, Meaning] => [row.id, {
  gloss: row.senses ? `${row.senses.lxx}; ${row.senses.nt}` : row.gloss,
  more: [...row.lxx.flatMap(([, , , glosses]) => glosses), ...row.strongs.flatMap((n) => [greekStrongs[n.slice(1)]?.g ?? '', greekStrongs[n.slice(1)]?.k ?? ''])].join('; '),
}]));
const hebrewStrongs = json<Strongs>('public/lexicon/strongs-hebrew.json');
const senses = new Map<string, string[]>();
for (const [, body] of index!.matchAll(/<entry id="\w+">(.*?)<\/entry>/gsu)) {
  const [strong, sense] = [/strong="(\d+)"/u.exec(body!)?.[1], /<def>([^<]*)/u.exec(body!)?.[1]];
  if (strong && sense) senses.set(strong, [...(senses.get(strong) ?? []), sense]);
}
const hebrewMeanings = new Map(Object.entries(hebrewStrongs).map(([n, { g = '', k = '' }]): [string, Meaning] =>
  [n, { gloss: senses.get(n)?.join('; ') ?? g, more: `${g}; ${k}` }]));
const nearGreek = closeness([...greekMeanings.values()]);
const nearByDefinition = closeness([...hebrewMeanings.values()]);
// Hebrew definitions are often bare ("to be", "properly"), so the glosses of the text itself count too.
const translations = new Map<Meaning, Map<string, number>>();
for (const book of OT_BOOKS) for (let chapter = 1; chapter <= book.chapters; chapter++) {
  const xml = readFileSync(await fetchPinned('macula-hebrew', `WLC/lowfat/${otChapterFile(book, chapter)}`), 'utf8');
  for (const [word] of xml.matchAll(/<w [^>]*>/gu)) {
    const getAttribute = (name: string) => new RegExp(` ${name}="([^"]*)"`, 'u').exec(word)?.[1] ?? null;
    const meaning = hebrewMeanings.get(hebrewEntryOf({ strong: getAttribute('strongnumberx') ?? undefined, pos: hboPosOf({ getAttribute }) }));
    if (!meaning) continue;
    const counts = translations.get(meaning) ?? new Map<string, number>();
    for (const idea of ideas(/ english="([^"]*)"/u.exec(word)?.[1] ?? '')) counts.set(idea, (counts.get(idea) ?? 0) + 1);
    translations.set(meaning, counts);
  }
}
const nearHebrew = (a: Meaning, b: Meaning) => Math.max(nearByDefinition(a, b), translatedAlike(translations.get(a), translations.get(b)));

const families = { grc: [...greek].filter(([, ids]) => ids.length > 1).sort(([a], [b]) => a.localeCompare(b, 'el'))
    .map(([root, ids]) => [root, ids, closePairs(ids, (id) => greekMeanings.get(id)!, nearGreek)]),
  hbo: hebrew.map(([root, words, aramaic]) => [root, words, aramaic, closePairs([...words, ...aramaic], (n) => hebrewMeanings.get(n)!, nearHebrew)]) };
const text = `{"grc":[\n${families.grc.map((f) => JSON.stringify(f)).join(',\n')}\n],"hbo":[\n${families.hbo.map((f) => JSON.stringify(f)).join(',\n')}\n]}\n`;
writeFileSync(join(REPO_ROOT, 'public/wordstudy/roots-v1.json'), text);
writeFileSync(join(REPO_ROOT, 'src/io/rootsRevision.json'), JSON.stringify(createHash('sha256').update(text).digest('hex').slice(0, 16)) + '\n');
console.log('roots: Greek', families.grc.length, 'Hebrew', hebrew.length, 'bytes', text.length);
