/** List every unglossed Swete word in display order from the pinned corpus. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import { greekLexicalKey } from '@/io/greekLexicalKey';
import { sweteDocumentToChapters } from '@/io/lxx';
import { LXX_BOOKS, LXX_WORKS } from '@/io/lxxBooks';
import { LxxMorphologySchema, lxxWordParts } from '@/io/lxxMorphology';
import { fetchPinned, REPO_ROOT } from './harness';

async function main() {
  const requested = new Set(process.argv.slice(2));
  const works = LXX_WORKS.filter(({ annotations, work }) =>
    annotations && (!requested.size || requested.has(work)));
  if (requested.size && requested.size !== works.length) throw new Error('Unknown LXX work code');
  console.log('book\tverse\tposition\tword\tlemma\tpart of speech\treason\tcontext');
  for (const { bookNum, work } of works) {
    const book = LXX_BOOKS.find(({ num }) => num === bookNum)!;
    const xml = await fetchPinned('swete', `data/tlg0527/tlg${work}/tlg0527.tlg${work}.1st1K-grc1.xml`);
    const document = new DOMParser().parseFromString(readFileSync(xml, 'utf8'), 'application/xml');
    const morph = LxxMorphologySchema.parse(JSON.parse(
      readFileSync(join(REPO_ROOT, 'public/lxx-morph', `${work}.json`), 'utf8')));
    const glossary = JSON.parse(readFileSync(join(REPO_ROOT, 'src/io/lxx-glosses', `${work}.json`), 'utf8')) as
      Partial<Record<string, string>>;
    const chapters = sweteDocumentToChapters(document as unknown as Document, book, morph);
    for (const chapter of chapters) {
      for (const verse of chapter.verses) {
        const display = (verse.editionText?.display ?? verse.editionText?.text ?? '').split(' ');
        const tokens = new Map(verse.tokens.map(token => [token.wordIndex, token]));
        for (const [index, chunk] of display.entries()) {
          const word = lxxWordParts(chunk);
          if (!word && !/\p{Script=Greek}/u.test(chunk)) continue;
          const token = tokens.get(index + 1);
          let reason: string;
          if (!word) reason = 'unrecognized Greek chunk';
          else if (!token) reason = 'missing morphology';
          else if (token.lxxAnnotation?.confidence === 'low') reason = 'low-confidence morphology';
          else if (!token.lemma || !token.pos || !glossary[greekLexicalKey(token.lemma, token.pos)]?.split(/[/;]/u, 1)[0]?.trim()) {
            reason = 'missing dictionary gloss';
          } else continue;
          const context = display.slice(Math.max(0, index - 4), index + 5).join(' ');
          console.log([book.name, verse.ref, index + 1, chunk, token?.lemma, token?.pos, reason, context].join('\t'));
        }
      }
    }
  }
}

void main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
