import type { ReadingChapter, Testament } from '@/domain/schema';
import { chapterCacheKey, getCachedChapter, getCachedKeys, putCachedChapters } from '@/persistence/db';
import { otChapterFile, type BookInfo } from './books';
import { englishLxxBook, loadEnglishLxxChapter, readerBook } from './englishLxx';
import { bsbChapterUrl, bsbJsonToChapter, bsbSourceId, restyleBsbChapter, type BsbSourceId } from './bsb';
import { LXX_CACHE_SOURCE, LXX_SOURCE, lxxAssetVersion, LXX_WORKS, lxxBookUrl, type OtEdition } from './lxxBooks';
import { LxxMorphologySchema, type LxxMorphology } from './lxxMorphology';
import { LxxSyntaxSchema, type LxxSyntax } from './lxxSyntax';
import { sweteXmlToChapters } from './lxx';
import { restyleGreekGlosses } from './divinePronouns';
import { greekXmlToChapters, hebrewXmlToChapters } from './lowfat';

/**
 * Corpus sources and the chapter loader. Ids are explicit and edition-aware
 * (never a vague "greek") so cached data can never silently cross editions.
 *
 * Fetch fallback chain per file: bundled fixture (John 1 / Genesis 1 only)
 * → local `public/` copy (none committed, but a deployment may add some)
 * → upstream raw GitHub. The service worker runtime-caches every corpus
 * response cache-first (src/sw.ts), so anything opened once works offline.
 */

export type SourceId = 'macula-greek-sblgnt-lowfat' | 'macula-hebrew-wlc-lowfat' | typeof LXX_SOURCE | BsbSourceId;

export interface SourceInfo {
  id: SourceId;
  label: string;
  testament: Testament;
  edition: string;
}

export const SOURCES: SourceInfo[] = [
  {
    id: 'macula-greek-sblgnt-lowfat',
    label: 'SBLGNT (MACULA Lowfat)',
    testament: 'gnt',
    edition: 'sblgnt',
  },
  {
    id: 'macula-hebrew-wlc-lowfat',
    label: 'WLC (MACULA Lowfat)',
    testament: 'ot',
    edition: 'wlc',
  },
];

export function sourceFor(testament: Testament, edition: OtEdition = 'hebrew'): SourceInfo {
  if (edition === 'bsb') {
    return { id: bsbSourceId(testament), label: 'Berean Standard Bible (BSB)', testament, edition: 'bsb' };
  }
  if (testament === 'ot' && edition === 'lxx') {
    return { id: LXX_SOURCE, label: 'Septuagint (Swete)', testament, edition: 'swete' };
  }
  return SOURCES.find((s) => s.testament === testament)!;
}

const GNT_UPSTREAM = 'https://raw.githubusercontent.com/Clear-Bible/macula-greek/main/SBLGNT/lowfat/';
const OT_UPSTREAM = 'https://raw.githubusercontent.com/Clear-Bible/macula-hebrew/main/WLC/lowfat/';

function base(): string {
  const b = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return b.endsWith('/') ? b : `${b}/`;
}

/** Candidate URLs for a GNT BOOK file, most-preferred first. */
export function gntBookUrls(book: BookInfo): string[] {
  const urls: string[] = [];
  if (book.num === 4) urls.push(`${base()}fixtures/gnt/john-1.xml`); // partial: ch 1 only
  urls.push(`${base()}gnt/${book.file}`, `${GNT_UPSTREAM}${book.file}`);
  return urls;
}

/** Candidate URLs for an OT CHAPTER file, most-preferred first. */
export function otChapterUrls(book: BookInfo, chapter: number): string[] {
  const file = otChapterFile(book, chapter);
  const urls: string[] = [];
  if (book.num === 1 && chapter === 1) urls.push(`${base()}fixtures/ot/${file}`);
  urls.push(`${base()}ot/${file}`, `${OT_UPSTREAM}${file}`);
  return urls;
}

async function fetchFirst(urls: string[], what: string, options?: RequestInit): Promise<string> {
  for (const url of urls) {
    try {
      const res = await (options ? fetch(url, options) : fetch(url));
      if (res.ok) return await res.text();
    } catch {
      /* try the next candidate */
    }
  }
  throw new Error(`Could not load ${what}. Check your connection and try again.`);
}

/**
 * In-memory chapter cache for the session. GNT books parse whole (upstream
 * ships one file per book, John ≈ 12 MB) — cache every chapter of a parsed
 * book so each book parses at most once. The IndexedDB layer
 * (src/persistence/db.ts) fronts this for cross-session reuse.
 */
const memory = new Map<string, ReadingChapter>();
const inflight = new Map<string, Promise<void>>();

export function chapterKey(testament: Testament, bookNum: number, chapter: number, edition?: OtEdition): string {
  return chapterCacheKey(sourceFor(testament, edition).id, bookNum, chapter);
}

function remember(chapters: ReadingChapter[], persist = true): void {
  for (const ch of chapters) {
    memory.set(chapterCacheKey(ch.sourceId, ch.bookNum, ch.chapter), ch);
  }
  // Persist normalized chapters so a book parses at most once per device.
  if (persist) void putCachedChapters(chapters);
}

/**
 * The GNT fixture holds John 1 only. When a fixture-served book later needs
 * another chapter, refetch past the fixture (index 1+ of the URL chain).
 */
async function loadGntBook(book: BookInfo, opts: { skipFixture?: boolean } = {}): Promise<void> {
  const urls = gntBookUrls(book);
  const xml = await fetchFirst(opts.skipFixture ? urls.slice(1) : urls, book.name);
  remember(greekXmlToChapters(xml, { sourceId: 'macula-greek-sblgnt-lowfat', book }));
}

async function loadOtChapterFile(book: BookInfo, chapter: number): Promise<void> {
  const xml = await fetchFirst(otChapterUrls(book, chapter), `${book.name} ${chapter}`);
  remember(hebrewXmlToChapters(xml, { sourceId: 'macula-hebrew-wlc-lowfat', book }));
}

async function loadBsbChapterFile(book: BookInfo, chapter: number): Promise<void> {
  const url = bsbChapterUrl(book.testament, book.num, chapter);
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Could not load BSB ${book.name} ${chapter} (HTTP ${res.status}).`);
    remember([bsbJsonToChapter(await res.json(), book, chapter)]);
  } catch (error) {
    // Offline after an update: show the copy an older version saved, but do not
    // store it under the new key, so its lines are read again when online.
    const id = bsbSourceId(book.testament);
    const saved = await getCachedChapter(`${id}-lines-v2/${book.num}/${chapter}`) ??
      await getCachedChapter(`${id}-lines-v1/${book.num}/${chapter}`) ??
      await getCachedChapter(`${id}/${book.num}/${chapter}`);
    if (!saved) throw error;
    remember([restyleBsbChapter(saved)], false);
  }
}

async function loadLxxMorphology(work: string, assetVersion: string, revision?: number): Promise<LxxMorphology | undefined> {
  try {
    const version = `?v=${assetVersion}${revision ? `-${revision}` : ''}`;
    const res = await fetch(`${base()}lxx-morph/${work}.json${version}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return undefined;
    const data = LxxMorphologySchema.safeParse(await res.json());
    if (data.success && data.data.work === work) return data.data;
  } catch {
    // Reading still works if the annotation file is unavailable.
  }
  return undefined;
}

async function loadLxxSyntax(work: string, assetVersion: string): Promise<LxxSyntax | undefined> {
  try {
    const version = `?v=${assetVersion}`;
    const res = await fetch(`${base()}lxx-syntax/${work}.json${version}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return undefined;
    const data = LxxSyntaxSchema.safeParse(await res.json());
    if (data.success && data.data.work === work) return data.data;
  } catch {
    // Reading still works if the syntax file is unavailable.
  }
  return undefined;
}

async function previousLxxChapter(bookNum: number, chapter: number): Promise<ReadingChapter | undefined> {
  const read = (key: string) => getCachedChapter(key, true);
  return await read(chapterCacheKey(LXX_SOURCE, bookNum, chapter)) ??
    await read(chapterCacheKey(LXX_SOURCE, bookNum, chapter, 'lxx-syntax-2')) ??
    await read(chapterCacheKey(LXX_SOURCE, bookNum, chapter, 'lxx-syntax-1')) ??
    await read(chapterCacheKey(LXX_SOURCE, bookNum, chapter, 'lxx-corpus-2')) ??
    await read(chapterCacheKey(LXX_SOURCE, bookNum, chapter, 'lxx-corpus-1')) ??
    await read(chapterCacheKey(LXX_SOURCE, bookNum, chapter, 'gloss-review-3')) ??
    await read(chapterCacheKey(LXX_SOURCE, bookNum, chapter, 'gloss-review-2')) ??
    await read(chapterCacheKey(LXX_SOURCE, bookNum, chapter, 'gloss-review-1')) ??
    await read(chapterCacheKey(LXX_SOURCE, bookNum, chapter, 'elision-2')) ??
    await read(chapterCacheKey(LXX_SOURCE, bookNum, chapter, 'brackets-1')) ??
    await read(chapterCacheKey(LXX_SOURCE, bookNum, chapter, null)) ??
    await read(`${LXX_CACHE_SOURCE}/${bookNum}/${chapter}`) ??
    await read(`${LXX_SOURCE}/${bookNum}/${chapter}`);
}

async function loadLxxBook(book: BookInfo): Promise<void> {
  // The corrected text exists only here: there is no fallback to the uncorrected scan.
  const url = `${base()}${lxxBookUrl(book.num).slice(1)}`;
  const version = lxxAssetVersion(book.num);
  const work = LXX_WORKS.find((entry) => entry.bookNum === book.num);
  const [xml, morphology, syntax] = await Promise.all([
    fetchFirst(
      [`${url}?v=${version}`],
      `${book.name} in Greek`,
      { headers: { Accept: 'application/xml' } },
    ),
    work?.annotations ? loadLxxMorphology(work.work, version, work.morphologyRevision) : undefined,
    work?.annotations ? loadLxxSyntax(work.work, version) : undefined,
  ]);
  // Retry an unavailable annotation file on the next app start.
  const chapters = sweteXmlToChapters(xml, book, morphology, syntax);
  if ((!morphology || !syntax) && work?.annotations) {
    const previous = await Promise.all(chapters.map(async (chapter) =>
      await previousLxxChapter(book.num, chapter.chapter) ?? chapter));
    remember(previous, false);
    return;
  }
  remember(chapters, Boolean(morphology) || !work?.annotations);
}

/** Offline after an update: the copy an older version saved, not stored again, so the book is read anew when online. */
async function previousGntChapter(bookNum: number, chapter: number): Promise<ReadingChapter | undefined> {
  // v4 is left out: its sentences no longer fit the schema.
  const saved = await getCachedChapter(`macula-greek-sblgnt-lowfat-v7/${bookNum}/${chapter}`) ??
    await getCachedChapter(`macula-greek-sblgnt-lowfat-v6/${bookNum}/${chapter}`) ??
    await getCachedChapter(`macula-greek-sblgnt-lowfat-v5/${bookNum}/${chapter}`) ??
    await getCachedChapter(`macula-greek-sblgnt-lowfat-v3/${bookNum}/${chapter}`) ??
    await getCachedChapter(`macula-greek-sblgnt-lowfat/${bookNum}/${chapter}`);
  return saved && restyleGreekGlosses([saved])[0];
}

/** Load one chapter (memory-cached; fetches/parses on miss). */
export async function loadChapter(
  testament: Testament,
  bookNum: number,
  chapter: number,
  edition: OtEdition = 'hebrew',
): Promise<ReadingChapter> {
  const bsb = edition === 'bsb';
  const lxx = testament === 'ot' && edition === 'lxx';
  const key = chapterKey(testament, bookNum, chapter, edition);
  const hit = memory.get(key);
  if (hit) return hit;

  const book = readerBook(testament, bookNum, edition);
  if (!book) throw new Error(`Unknown ${testament} book ${bookNum}`);
  if (chapter < 1 || chapter > book.chapters) {
    throw new Error(`${book.name} has ${book.chapters} chapters (asked for ${chapter}).`);
  }

  // The service worker keeps these files, so they are not stored twice.
  const other = englishLxxBook(testament, bookNum, edition);
  if (other) {
    const english = await loadEnglishLxxChapter(other, chapter);
    memory.set(key, english);
    return english;
  }

  // IndexedDB: normalized chapters survive sessions (validated on read).
  const cached = await getCachedChapter(key);
  if (cached) {
    memory.set(key, cached);
    return cached;
  }

  // Deduplicate concurrent loads of the same file (a GNT book load serves
  // many chapter requests at once).
  const loadKey = bsb ? key : lxx ? `lxx/${bookNum}` : testament === 'gnt' ? `gnt/${bookNum}` : key;
  const track = (p: Promise<void>): Promise<void> => {
    inflight.set(loadKey, p);
    // Cleanup must not spawn a floating rejected promise — swallow first.
    void p.catch(() => {}).finally(() => {
      if (inflight.get(loadKey) === p) inflight.delete(loadKey);
    });
    return p;
  };
  try {
    await (inflight.get(loadKey) ??
      track(
        bsb
          ? loadBsbChapterFile(book, chapter)
          : lxx
            ? loadLxxBook(book)
            : testament === 'gnt'
              ? loadGntBook(book)
              : loadOtChapterFile(book, chapter),
      ));
  } catch (error) {
    // An offline upgrade can use either the previous annotated or reading-only chapter.
    const previous = lxx
      ? await previousLxxChapter(bookNum, chapter)
      : testament === 'gnt' && !bsb
        ? await previousGntChapter(bookNum, chapter)
        : testament === 'ot' && !bsb
          ? await getCachedChapter(`macula-hebrew-wlc-lowfat-v3/${bookNum}/${chapter}`) ??
            await getCachedChapter(`macula-hebrew-wlc-lowfat-v2/${bookNum}/${chapter}`)
          : undefined;
    if (previous) return previous;
    throw error;
  }

  let loaded = memory.get(key);
  if (!loaded && testament === 'gnt' && !bsb) {
    // Book was served by the partial fixture; fetch the real book file.
    try {
      await track(loadGntBook(book, { skipFixture: true }));
    } catch (error) {
      const previous = await previousGntChapter(bookNum, chapter);
      if (previous) return previous;
      throw error;
    }
    loaded = memory.get(key);
  }
  if (!loaded) {
    throw new Error(`${book.name} ${chapter} is not present in the source data.`);
  }
  return loaded;
}

/** How many chapters ahead/behind the visible range to warm (docs/config.md).
 *  Matches the reader's window radius so the ±2 chapters are cached ahead. */
export const PREFETCH_CHAPTERS = 2;

/** Warm the caches for chapters adjacent to `chapter` — fire and forget. */
export function prefetchAdjacent(testament: Testament, bookNum: number, chapter: number, edition?: OtEdition): void {
  const book = readerBook(testament, bookNum, edition ?? 'hebrew');
  if (!book) return;
  for (let d = 1; d <= PREFETCH_CHAPTERS; d++) {
    for (const c of [chapter - d, chapter + d]) {
      if (c >= 1 && c <= book.chapters) {
        void loadChapter(testament, bookNum, c, edition).catch(() => {
          /* prefetch is best-effort */
        });
      }
    }
  }
}

/**
 * Whether a whole book is on the device. A Greek book comes as one file, so its last chapter tells
 * (John's first alone is bundled); the Hebrew comes chapter by chapter.
 */
export async function isBookDownloaded(testament: Testament, bookNum: number, edition?: OtEdition): Promise<boolean> {
  const book = readerBook(testament, bookNum, edition ?? 'hebrew');
  if (!book) return false;
  if (testament === 'ot' && edition !== 'lxx') {
    const saved = await getCachedKeys();
    return Array.from({ length: book.chapters }, (_, i) => chapterKey(testament, bookNum, i + 1, edition))
      .every((key) => memory.has(key) || saved.has(key));
  }
  const key = chapterKey(testament, bookNum, book.chapters, edition);
  return memory.has(key) || await getCachedChapter(key) !== undefined;
}

/** Synchronous cache peek (used by search over already-loaded scope). */
export function peekChapter(
  testament: Testament,
  bookNum: number,
  chapter: number,
  edition?: OtEdition,
): ReadingChapter | undefined {
  return memory.get(chapterKey(testament, bookNum, chapter, edition));
}

/** Test hook: clear the in-memory cache. */
export function clearMemoryCache(): void {
  memory.clear();
  inflight.clear();
}
