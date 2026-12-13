/** List every unglossed Swete word in display order from the pinned corpus. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { DOMParser } from '@xmldom/xmldom';
import { greekLexicalKey } from '@/io/greekLexicalKey';
import { sweteDocumentToChapters } from '@/io/lxx';
import { lxxContextTokens } from '@/io/lxxContextGlosses';
import { LXX_BOOKS, LXX_WORKS } from '@/io/lxxBooks';
import { LxxMorphologySchema, lxxWordParts } from '@/io/lxxMorphology';
import { fetchPinned, REPO_ROOT } from './harness';

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { brenton: { type: 'string' } },
  });
  const requested = new Set(positionals);
  const brenton = new Map<string, string>();
  if (values.brenton) {
    for (const line of readFileSync(values.brenton, 'utf8').split(/\r?\n/u)) {
      const row = /^([A-Z0-9]{3} \d+:\d+) (.+)$/u.exec(line);
      if (row) brenton.set(row[1]!, row[2]!);
    }
    if (brenton.size === 0) throw new Error('Expected a Brenton verse-per-line text file');
  }
  const works = LXX_WORKS.filter(({ annotations, work }) =>
    annotations && (!requested.size || requested.has(work)));
  if (requested.size && requested.size !== works.length) throw new Error('Unknown LXX work code');
  const comparisonColumns = values.brenton ? '\tBrenton candidate reference\tBrenton candidate verse' : '';
  console.log('book\tverse\tposition\tword\tlemma\tpart of speech\treason\tcontext' + comparisonColumns);
  for (const { bookNum, work } of works) {
    const book = LXX_BOOKS.find(({ num }) => num === bookNum)!;
    const brentonCode = ({ '001': 'GEN', '027': 'PSA', '041': 'JON', '042': 'NAM', '043': 'HAB',
      '044': 'ZEP', '049': 'JER', '050': 'BAR' } as Record<string, string>)[work];
    const xml = await fetchPinned('swete', `data/tlg0527/tlg${work}/tlg0527.tlg${work}.1st1K-grc1.xml`);
    const document = new DOMParser().parseFromString(readFileSync(xml, 'utf8'), 'application/xml');
    const morph = LxxMorphologySchema.parse(JSON.parse(
      readFileSync(join(REPO_ROOT, 'public/lxx-morph', `${work}.json`), 'utf8')));
    const glossary = JSON.parse(readFileSync(join(REPO_ROOT, 'src/io/lxx-glosses', `${work}.json`), 'utf8')) as
      Partial<Record<string, string>>;
    const chapters = sweteDocumentToChapters(document as unknown as Document, book, morph);
    for (const chapter of chapters) {
      for (const verse of chapter.verses) {
        const text = verse.editionText?.display ?? verse.editionText?.text ?? '';
        const display = text.split(' ');
        const contextTokens = new Set(lxxContextTokens(verse, text).map(token => token.wordIndex));
        const brentonRef = `${brentonCode} ${chapter.chapterLabel ?? chapter.chapter}:${verse.editionText?.label}`;
        const candidate = brenton.get(brentonRef);
        const tokens = new Map(verse.tokens.map(token => [token.wordIndex, token]));
        for (const [index, chunk] of display.entries()) {
          const word = lxxWordParts(chunk);
          if (!word && !/\p{Script=Greek}/u.test(chunk)) continue;
          const token = tokens.get(index + 1);
          let reason: string;
          if (!word) reason = 'unrecognized Greek chunk';
          else if (!token && contextTokens.has(index + 1)) continue;
          else if (!token) reason = 'missing morphology';
          else if (token.lxxAnnotation?.confidence === 'low') reason = 'low-confidence morphology';
          else if (!token.lemma || !token.pos || !glossary[greekLexicalKey(token.lemma, token.pos)]?.split(/[/;]/u, 1)[0]?.trim()) {
            reason = 'missing dictionary gloss';
          } else continue;
          const context = display.slice(Math.max(0, index - 4), index + 5).join(' ');
          const fields = [book.name, verse.ref, index + 1, chunk, token?.lemma, token?.pos, reason, context];
          if (values.brenton) fields.push(candidate ? brentonRef : undefined, candidate);
          console.log(fields.join('\t'));
        }
      }
    }
  }
}

void main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
