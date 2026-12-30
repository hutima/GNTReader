import { expect, it, vi } from 'vitest';
import { LXX_SOURCE, lxxAssetVersion } from '@/io/lxxBooks';
import { chapterCacheKey, getCachedChapter, putCachedChapters } from '@/persistence/db';
import { clearMemoryCache, loadChapter } from '@/io/sources';

const entries = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb', () => ({
  openDB: async () => ({
    get: async (_store: string, key: string) => entries.get(key),
    transaction: () => ({
      store: { put: (value: unknown, key: string) => entries.set(key, value) },
      done: Promise.resolve(),
    }),
  }),
}));

it('uses stale LXX chapters only as offline fallbacks and reuses a fresh snapshot', async () => {
  const chapter = {
    sourceId: LXX_SOURCE, testament: 'ot' as const, language: 'grc' as const,
    book: 'Ruth', bookNum: 8, chapter: 1, verses: [],
  };
  const key = chapterCacheKey(LXX_SOURCE, 8, 1);
  const fetch = vi.fn().mockRejectedValue(new Error('offline'));
  vi.stubGlobal('indexedDB', {});
  vi.stubGlobal('fetch', fetch);
  clearMemoryCache();
  try {
    for (const old of [chapter, { ...chapter, assetVersion: 'previous' }]) {
      entries.set(key, old);
      expect(await getCachedChapter(key)).toBeUndefined();
      expect(await loadChapter('ot', 8, 1, 'lxx')).toEqual(chapter);
      expect(fetch).toHaveBeenCalled();
      fetch.mockClear();
    }
    await putCachedChapters([chapter]);
    expect(entries.get(key)).toMatchObject({ assetVersion: lxxAssetVersion(8) });
    expect(await loadChapter('ot', 8, 1, 'lxx')).toEqual(chapter);
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    clearMemoryCache();
    entries.clear();
    vi.unstubAllGlobals();
  }
});
