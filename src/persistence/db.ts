import { openDB, type IDBPDatabase } from 'idb';
import { ReadingChapterSchema, type ReadingChapter } from '@/domain/schema';
import { LXX_CACHE_SOURCE, LXX_SOURCE, LXX_TOKENIZATION_REVISION, LXX_WORKS, lxxAssetVersion } from '@/io/lxxBooks';

/**
 * IndexedDB cache of NORMALIZED chapters, so a 12 MB GNT book parses at most
 * once per device rather than once per session (the raw XML additionally
 * sits in the SW runtime cache). Zod-validated on read: an entry written by
 * an older schema simply misses and gets re-fetched — bump DB_VERSION only
 * for keyPath/index changes (docs/config.md).
 *
 * Everything degrades to a no-op where IndexedDB is unavailable (tests,
 * private browsing) — reads miss, writes vanish, the loader still works.
 */

export const DB_NAME = 'gnt-reader';
// v2: the token model gained `syntax` (role + clause); drop stale normalized
// chapters on upgrade so they re-parse (the raw XML is still SW-cached, so this
// is offline-safe). Bump for any keyPath/shape change (docs/config.md).
export const DB_VERSION = 2;
const CHAPTERS = 'chapters';

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function db(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(d, oldVersion, _newVersion, tx) {
        if (!d.objectStoreNames.contains(CHAPTERS)) {
          d.createObjectStore(CHAPTERS);
        } else if (oldVersion < 2) {
          // Token shape changed (added syntax) — clear so entries re-parse.
          void tx.objectStore(CHAPTERS).clear();
        }
      },
    });
  }
  return dbPromise;
}

export function chapterCacheKey(sourceId: string, bookNum: number, chapter: number, tokenizationRevision: string | null = LXX_TOKENIZATION_REVISION): string {
  // v2: publisher line and title marks. v3: divine pronouns in lowercase. Each bump reparses the cached raw chapter.
  if (sourceId.startsWith('berean-standard-bible-')) return `${sourceId}-lines-v3/${bookNum}/${chapter}`;
  // v2: divine pronouns in lowercase in the glosses. v3: one id per clause, participle uses. v4: sentences. v5: the word that stands for a subject. v6: words that introduce a clause. v7: whom a pronoun refers to. v8: and which word that is.
  if (sourceId === 'macula-greek-sblgnt-lowfat') return `${sourceId}-v8/${bookNum}/${chapter}`;
  // v2: one id per clause. v3: sentences. v4: glosses at the part of the word they translate.
  if (sourceId.startsWith('macula-hebrew')) return `${sourceId}-v4/${bookNum}/${chapter}`;
  if (sourceId !== LXX_SOURCE) return `${sourceId}/${bookNum}/${chapter}`;
  const revision = LXX_WORKS.find((work) => work.bookNum === bookNum)?.morphologyRevision;
  const source = revision ? `${LXX_SOURCE}-v${revision}` : LXX_CACHE_SOURCE;
  const version = tokenizationRevision ? `${source}-${tokenizationRevision}` : source;
  return `${version}/${bookNum}/${chapter}`;
}

export async function getCachedChapter(key: string, allowStale = false): Promise<ReadingChapter | undefined> {
  if (!hasIndexedDb()) return undefined;
  try {
    const raw: unknown = await (await db()).get(CHAPTERS, key);
    if (raw == null) return undefined;
    const parsed = ReadingChapterSchema.safeParse(raw);
    if (!parsed.success) return undefined;
    // Keep one offline copy per existing key, including pre-digest entries.
    if (!allowStale && parsed.data.sourceId === LXX_SOURCE &&
        (raw as { assetVersion?: string }).assetVersion !== lxxAssetVersion(parsed.data.bookNum)) {
      return undefined;
    }
    return parsed.data;
  } catch {
    return undefined; // cache read failure must never break reading
  }
}

/** Keys of the stored chapters, without reading them. */
export async function getCachedKeys(): Promise<Set<IDBValidKey>> {
  if (!hasIndexedDb()) return new Set();
  try {
    return new Set(await (await db()).getAllKeys(CHAPTERS));
  } catch {
    return new Set();
  }
}

export async function putCachedChapters(chapters: ReadingChapter[]): Promise<void> {
  if (!hasIndexedDb() || chapters.length === 0) return;
  try {
    const d = await db();
    const tx = d.transaction(CHAPTERS, 'readwrite');
    await Promise.all([
      ...chapters.map((ch) =>
        tx.store.put(
          ch.sourceId === LXX_SOURCE ? { ...ch, assetVersion: lxxAssetVersion(ch.bookNum) } : ch,
          chapterCacheKey(ch.sourceId, ch.bookNum, ch.chapter),
        ),
      ),
      tx.done,
    ]);
  } catch {
    /* quota/private mode — persistence is best-effort */
  }
}

/** Wipe the normalized-chapter cache (dev/debug affordance). */
export async function clearChapterCache(): Promise<void> {
  if (!hasIndexedDb()) return;
  try {
    await (await db()).clear(CHAPTERS);
  } catch {
    /* best-effort */
  }
}
