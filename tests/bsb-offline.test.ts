import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReadingChapter } from '@/domain/schema';

const cached = vi.hoisted(() => new Map<string, unknown>());
const put = vi.hoisted(() => vi.fn());
vi.mock('@/persistence/db', async (original) => ({
  ...(await original<typeof import('@/persistence/db')>()),
  getCachedChapter: async (key: string) => cached.get(key) as ReadingChapter | undefined,
  putCachedChapters: put,
}));

describe('BSB chapters saved by an older version', () => {
  beforeEach(() => { cached.clear(); put.mockClear(); vi.resetModules(); vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline'))); });

  it('are shown offline, but not stored as the new format', async () => {
    const saved = { sourceId: 'berean-standard-bible-ot', testament: 'ot', language: 'hbo', book: 'Psalms', bookNum: 19, chapter: 3, verses: [] };
    cached.set('berean-standard-bible-ot/19/3', saved);
    const { loadChapter } = await import('@/io/sources');
    await expect(loadChapter('ot', 19, 3, 'bsb')).resolves.toEqual(saved);
    expect(put).not.toHaveBeenCalled();
    await expect(loadChapter('ot', 19, 4, 'bsb')).rejects.toThrow('offline');
  });

  it('get lowercase divine pronouns', async () => {
    const verse = { id: 'v', testament: 'ot', language: 'hbo', book: 'Psalms', bookNum: 19, chapter: 3, verse: 3, ref: 'Psalms 3:3', tokens: [],
      editionText: { label: '3', text: 'But You, O LORD', heading: '' } };
    cached.set('berean-standard-bible-ot-lines-v2/19/3', { sourceId: 'berean-standard-bible-ot', testament: 'ot', language: 'hbo', book: 'Psalms', bookNum: 19, chapter: 3, verses: [verse] });
    const { loadChapter } = await import('@/io/sources');
    expect((await loadChapter('ot', 19, 3, 'bsb')).verses[0]!.editionText!.text).toBe('But you, O LORD');
  });
});

describe('Greek New Testament chapters saved by an older version', () => {
  beforeEach(() => { cached.clear(); put.mockClear(); vi.resetModules(); vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline'))); });

  it('are shown offline with lowercase divine pronouns in the glosses, and not stored again', async () => {
    const identity = { testament: 'gnt', language: 'grc', book: 'Mark', bookNum: 2, chapter: 1 };
    const token = (gloss: string) => ({ ...identity, id: gloss, sourceId: 'macula-greek-sblgnt-lowfat', verse: 1, wordIndex: 1, subIndex: 0, surface: 'x', gloss, after: ' ' });
    cached.set('macula-greek-sblgnt-lowfat/2/1', { ...identity, sourceId: 'macula-greek-sblgnt-lowfat',
      verses: [{ ...identity, id: 'v', verse: 1, ref: 'Mark 1:1', tokens: [token('through'), token('Him')] }] });
    const { loadChapter } = await import('@/io/sources');
    const chapter = await loadChapter('gnt', 2, 1);
    expect(chapter.verses[0]!.tokens.map((t) => t.gloss)).toEqual(['through', 'him']);
    expect(put).not.toHaveBeenCalled();
    await expect(loadChapter('gnt', 2, 2)).rejects.toThrow();
  });
});
