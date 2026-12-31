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
});
