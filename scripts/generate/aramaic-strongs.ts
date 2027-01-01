/**
 * The Strong's numbers whose entry is Aramaic ("Chaldee"), for the "(A)" after them: `src/io/aramaicStrongs.json`.
 * The Open Scriptures lexical index lists them in its Aramaic part. An entry in both parts (names such as H746
 * Arioch) is Hebrew in Strong's. `xml:lang` in `HebrewStrong.xml` is not enough: it misses H426 and 27 others.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fetchPinned, REPO_ROOT } from './harness';

const index = readFileSync(await fetchPinned('hebrew-lexicon', 'LexicalIndex.xml'), 'utf8');
const numbers = (language: string) => new Set([...index.matchAll(new RegExp(`<part xml:lang="${language}">(.*?)</part>`, 'gsu'))]
  .flatMap(([, part]) => [...part!.matchAll(/ strong="(\d+)"/gu)].map(([, strong]) => Number(strong))));
const hebrew = numbers('heb');
const aramaic = [...numbers('arc')].filter((strong) => !hebrew.has(strong)).sort((a, b) => a - b);
writeFileSync(join(REPO_ROOT, 'src/io/aramaicStrongs.json'), JSON.stringify(aramaic) + '\n');
console.log('Aramaic entries', aramaic.length);
