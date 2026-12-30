// Export reader text after all sequential manifest repairs, alongside the XML reading.
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { DOMParser } from '@xmldom/xmldom';
import { sweteDocumentToChapters } from '@/io/lxx';
import { LXX_BOOKS, LXX_REVISION, LXX_WORKS } from '@/io/lxxBooks';
import { REPO_ROOT } from './harness';

const dir = join(REPO_ROOT, '.generate-cache/lxx-syntax/swete');
mkdirSync(dir, { recursive: true });
for (const { work, bookNum, swetePath, textCorrections } of LXX_WORKS) {
  const path = swetePath.startsWith('public/') ? swetePath : join('.generate-cache/swete', LXX_REVISION, swetePath);
  const xml = readFileSync(join(REPO_ROOT, path));
  const doc = new DOMParser().parseFromString(xml.toString(), 'application/xml');
  const book = LXX_BOOKS.find(b => b.num === bookNum)!;
  const base: Record<string, string> = {};
  const duplicates: Record<string, {text: string, display: string}[]> = {};
  const original: Record<string, string> = {};
  for (const ch of sweteDocumentToChapters(doc as unknown as Document, book)) {
    const chapter = ch.chapterLabel ?? String(ch.chapter);
    for (const { editionText } of ch.verses) {
      if (!editionText) continue;
      const { label, text, display } = editionText;
      const key = chapter ? chapter + ':' + label : label;
      if (Object.prototype.hasOwnProperty.call(base, key)) {
        (duplicates[key] ??= [{text: original[key]!, display: base[key]!}]).push({text, display: display ?? text});
        continue;
      }
      base[key] = display ?? text;
      original[key] = text;
    }
  }
  const output = join(dir, work + '.json');
  writeFileSync(output + '.tmp', JSON.stringify({
    work, path, revision: LXX_REVISION, sha256: createHash('sha256').update(xml).digest('hex'),
    original, base, duplicates, protectedVerses: Object.keys(textCorrections ?? {}),
  }));
  renameSync(output + '.tmp', output);
}
