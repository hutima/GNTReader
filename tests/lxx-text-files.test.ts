/** The corrected LXX text in public/lxx/*.xml is final: check it against the committed annotations. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, it, vi } from 'vitest';
import { sweteDocumentToChapters } from '@/io/lxx';
import { LXX_BOOKS, LXX_WORKS, lxxBookUrl } from '@/io/lxxBooks';
import { lxxVerseFingerprint } from '@/io/lxxMorphology';
import { clearMemoryCache, loadChapter } from '@/io/sources';

const root = join(__dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

/** Verse key to every text carrying it, as the reader parses the real file. */
function verseTexts({ bookNum, swetePath }: (typeof LXX_WORKS)[number]): Map<string, string[]> {
  const errors: string[] = [];
  const doc = new DOMParser({
    onError: (level, message) => { if (level !== 'warning') errors.push(message); },
  }).parseFromString(read(swetePath), 'application/xml');
  expect(errors, swetePath).toEqual([]);
  const texts = new Map<string, string[]>();
  const book = LXX_BOOKS.find((entry) => entry.num === bookNum)!;
  for (const chapter of sweteDocumentToChapters(doc as unknown as Document, book)) {
    const label = chapter.chapterLabel ?? String(chapter.chapter);
    for (const { editionText } of chapter.verses) {
      const key = label ? `${label}:${editionText!.label}` : editionText!.label;
      texts.set(key, [...(texts.get(key) ?? []), editionText!.text]);
    }
  }
  return texts;
}

describe('corrected LXX text files', () => {
  it('parse, and match every morphology and syntax row by fingerprint and word count', () => {
    expect(LXX_WORKS).toHaveLength(57);
    const restored: Record<string, string[]> = {
      '012': ['23:30'],
      '027': ['28', '29', '30', '31', '32', '33', '34', '35', '131', '133'].map((verse) => `118:${verse}`),
      '011': ['4:22', '8:22'],
    };
    const bad: string[] = [];
    for (const work of LXX_WORKS) {
      const texts = verseTexts(work);
      for (const key of restored[work.work] ?? []) expect(texts.has(key), `${work.work} ${key}`).toBe(true);
      if (work.work === '001') expect(texts.get('1:1')![0]).toMatch(/^Ἐν ἀρχῇ/u);
      for (const [folder, perWord] of [['lxx-morph', 1], ['lxx-syntax', 2]] as const) {
        if (!work.annotations) continue;
        const { verses } = JSON.parse(read(`public/${folder}/${work.work}.json`)) as
          { verses: Record<string, [string, number[]]> };
        for (const [key, [fingerprint, row]] of Object.entries(verses)) {
          const matches = texts.get(key)?.some((text) =>
            lxxVerseFingerprint(text) === fingerprint && text.split(' ').length * perWord === row.length);
          if (!matches) bad.push(`${folder}/${work.work} ${key}`);
        }
      }
    }
    expect(bad).toEqual([]);
  }, 20_000);

  it('are the only LXX text source', async () => {
    for (const { bookNum } of LXX_WORKS) expect(lxxBookUrl(bookNum)).toMatch(/^\/lxx\//u);
    expect(read('src/sw.ts')).not.toContain('First1KGreek');
  });

  it('are requested once, with no GitHub fallback when the fetch fails', async () => {
    const fetch = vi.fn((_url: string) => Promise.reject(new Error('offline')));
    vi.stubGlobal('fetch', fetch);
    clearMemoryCache();
    try {
      await expect(loadChapter('ot', 1, 1, 'lxx')).rejects.toThrow();
      const urls = fetch.mock.calls.map(([url]) => String(url));
      expect(urls.filter((url) => url.includes('.xml'))).toHaveLength(1);
      expect(urls.find((url) => url.includes('.xml'))).toMatch(/^\/lxx\//u);
      expect(urls.filter((url) => url.includes('githubusercontent'))).toEqual([]);
    } finally {
      clearMemoryCache();
      vi.unstubAllGlobals();
    }
  });
});
