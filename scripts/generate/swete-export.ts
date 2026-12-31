// Export the reader text of public/lxx/*.xml for the wave tools. `original` repeats `base` (the scan is in git, 912e2fa);
// `protectedVerses` are the verses already corrected by hand or by a wave (lxx-scan-corrections.json).
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { DOMParser } from '@xmldom/xmldom';
import { sweteDocumentToChapters } from '@/io/lxx';
import { LXX_BOOKS, LXX_REVISION, LXX_WORKS } from '@/io/lxxBooks';
import { REPO_ROOT } from './harness';

const dir = join(REPO_ROOT, '.generate-cache/lxx-syntax/swete');
mkdirSync(dir, { recursive: true });
const { works: corrected } = JSON.parse(readFileSync(join(REPO_ROOT, 'scripts/generate/lxx-scan-corrections.json'), 'utf8')) as
  { works: Record<string, { corrections: object }> };
for (const { work, bookNum, swetePath: path } of LXX_WORKS) {
  const xml = readFileSync(join(REPO_ROOT, path));
  const doc = new DOMParser().parseFromString(xml.toString(), 'application/xml');
  const book = LXX_BOOKS.find(b => b.num === bookNum)!;
  const base: Record<string, string> = {};
  const duplicates: Record<string, {text: string, display: string}[]> = {};
  for (const ch of sweteDocumentToChapters(doc as unknown as Document, book)) {
    const chapter = ch.chapterLabel ?? String(ch.chapter);
    for (const { editionText } of ch.verses) {
      if (!editionText) continue;
      const { label, text } = editionText;
      const key = chapter ? chapter + ':' + label : label;
      if (Object.prototype.hasOwnProperty.call(base, key)) {
        (duplicates[key] ??= [{text: base[key]!, display: base[key]!}]).push({text, display: text});
        continue;
      }
      base[key] = text;
    }
  }
  const output = join(dir, work + '.json');
  writeFileSync(output + '.tmp', JSON.stringify({
    work, path, revision: LXX_REVISION, sha256: createHash('sha256').update(xml).digest('hex'),
    original: base, base, duplicates, protectedVerses: Object.keys(corrected[work]?.corrections ?? {}),
  }));
  renameSync(output + '.tmp', output);
}
