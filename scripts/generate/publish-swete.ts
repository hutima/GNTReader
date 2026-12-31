// Publish the local experimental Lowfat export by chapter. Run from the repository root:
// node --import tsx scripts/generate/publish-swete.ts
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { LXX_MANIFEST } from '../../src/io/lxxManifest';

const src = '.generate-cache/lxx-syntax/qc-tools/v122/trees/lowfat';
const dest = 'public/lxx-lowfat';
const books = [];
const credits = 'https://github.com/hutima/GNTReader/blob/main/docs/data-sources-and-licenses.md';
const serializer = new XMLSerializer();
for (const { work, name, abbr, reader } of LXX_MANIFEST) {
  if (!reader || !work || !existsSync(join(src, work + '.xml'))) continue;
  const input = readFileSync(join(src, work + '.xml'), 'utf8');
  const doc = new DOMParser().parseFromString(input, 'application/xml');
  if (doc.documentElement?.getAttribute('name') !== work) throw Error(work);
  const labels = reader.chapterLabels ?? Array.from({ length: reader.chapters }, (_, i) => String(i + 1));
  const chapters = labels.map(() => [] as string[]);
  // Preserve complete sentences, including those spanning a chapter boundary.
  for (const sentence of Array.from(doc.getElementsByTagName('sentence'))) {
    const refs = Array.from(sentence.getElementsByTagName('milestone'), m => m.getAttribute('id')!.slice(work.length + 1));
    if (!refs.length || !sentence.getElementsByTagName('w').length) throw Error('Empty sentence in ' + work);
    for (const label of new Set(refs.map(ref => ref.includes(':') ? ref.split(':')[0] : ''))) {
      const index = labels.indexOf(label);
      if (index < 0) throw Error(work + ' unknown chapter ' + label);
      chapters[index].push(serializer.serializeToString(sentence));
    }
  }
  const dir = join(dest, work);
  mkdirSync(dir, { recursive: true });
  const hash = createHash('sha256');
  chapters.forEach((sentences, i) => {
    if (!sentences.length) throw Error(work + ' missing chapter ' + (i + 1));
    const xml = '<book name="' + work + '">\n<!-- Experimental Swete trees. Credits and licenses: ' + credits + ' -->\n'
      + sentences.join('\n') + '\n</book>\n';
    hash.update(xml);
    writeFileSync(join(dir, (i + 1) + '.xml'), xml);
  });
  books.push({ num: Number(work), code: work, name, abbr, chapters: chapters.length,
    chapterLabels: reader.chapterLabels, revision: hash.digest('hex').slice(0, 12) });
  console.log(work, name, chapters.length);
}
if (!books.length) throw Error('No trial exports found');
books.sort((a, b) => a.num - b.num);
writeFileSync(join(dest, 'index.json'), JSON.stringify({ version: 1, credits, books }, null, 2) + '\n');
