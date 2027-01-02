/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';

// Hand-written service worker (injectManifest). The page side lives in
// src/pwa/pwa.ts. The update invariants are adopted from a hardened
// production PWA and recorded in ADR-0001 — do not "simplify" them back to
// skipWaiting-on-install (FL-001).

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null } | string>;
};

// INVARIANT 1: install precaches the app shell and then WAITS — no
// skipWaiting() here. Activating mid-launch froze installed iOS PWAs.
// `rev` (src/io/greekLexicon.ts) is ignored when matching: changed data reaches
// users through the precache revision of the new app version.
precacheAndRoute(self.__WB_MANIFEST, {
  ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^rev$/],
});
cleanupOutdatedCaches();

/**
 * Runtime cache for on-demand, immutable data: corpus XML (MACULA Greek /
 * Hebrew, bundled fixtures), the Strong's lexicon JSON, generated
 * vocabulary-progress + word-study index JSON (`public/progress/`,
 * `public/wordstudy/`), and pinned supplemental lexicon source files
 * (Dodson Greek and BDB/Open Scriptures Hebrew). Cache-first — anything
 * fetched once stays readable offline. NEVER precached (a testament is tens
 * of MB); the exception is PRECACHED_LEXICONS below. Bump this name in the
 * same commit as any change to the URL scheme or shape of the cached data
 * (docs/config.md).
 */
export const CORPUS_CACHE = 'corpus-v68';

function isSupplementalLexiconRequest(url: URL): boolean {
  if (url.hostname !== 'raw.githubusercontent.com') return false;
  return (
    url.pathname ===
      '/biblicalhumanities/Dodson-Greek-Lexicon/74f70358d4acfaf2f980bf2feb58ab7115cbbcbc/dodson.csv' ||
    url.pathname ===
      '/openscriptures/HebrewLexicon/21c9add13bc727d3a951361778e97e3ff7afd1ce/LexicalIndex.xml' ||
    url.pathname ===
      '/openscriptures/HebrewLexicon/21c9add13bc727d3a951361778e97e3ff7afd1ce/BrownDriverBriggs.xml'
  );
}

/** Installed with the app (vite.config.ts), so not stored a second time here. */
const PRECACHED_LEXICONS = [
  'lexicon/strongs-greek.json',
  'lexicon/strongs-hebrew.json',
  'wordstudy/greek-lexicon-v1-shared.json',
  'wordstudy/greek-lexicon-v1-nt.json',
  'wordstudy/greek-lexicon-v1-lxx.json',
  'wordstudy/hebrew-lexicon-v1.json',
  'wordstudy/roots-v1.json',
].map((file) => new URL(file, self.location.href).pathname);

function isCorpusRequest(url: URL): boolean {
  const p = url.pathname;
  if (url.origin === self.location.origin && PRECACHED_LEXICONS.includes(p)) return false;
  return (
    (p.endsWith('.xml') &&
      (p.includes('/fixtures/') ||
        p.includes('/gnt/') ||
        p.includes('/ot/') ||
        (url.origin === self.location.origin && p.includes('/lxx/')) ||
        p.includes('macula-greek') ||
        p.includes('macula-hebrew'))) ||
    (p.includes('/lexicon/') && p.endsWith('.json')) ||
    (p.includes('/progress/') && p.endsWith('.json')) ||
    (p.includes('/wordstudy/') && p.endsWith('.json')) ||
    (url.origin === self.location.origin && p.includes('/lxx-morph/') && p.endsWith('.json')) ||
    (url.origin === self.location.origin && p.includes('/lxx-syntax/') && p.endsWith('.json')) ||
    (url.origin === self.location.origin && p.includes('/bsb-interlinear/') && p.endsWith('.json')) ||
    (url.origin === self.location.origin && p.includes('/variants/') && p.endsWith('.json')) ||
    (url.origin === self.location.origin && p.includes('/english-lxx/') && p.endsWith('.json')) ||
    (url.hostname === 'bible.helloao.org' && p.startsWith('/api/BSB/') && p.endsWith('.json')) ||
    isSupplementalLexiconRequest(url)
  );
}

/** Keeps a response; a file with a `rev` in its URL replaces its earlier revisions. */
async function store(cache: Cache, request: Request, response: Response, revised: boolean): Promise<void> {
  await cache.put(request, response);
  if (!revised) return;
  for (const key of await cache.keys(request, { ignoreSearch: true })) {
    if (key.url !== request.url) await cache.delete(key);
  }
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (!isCorpusRequest(url)) return;
  event.respondWith(
    caches.open(CORPUS_CACHE).then(async (cache) => {
      const hit = await cache.match(event.request);
      if (hit) return hit;
      const revised = url.searchParams.has('rev');
      let res: Response;
      try {
        res = await fetch(event.request);
      } catch (error) {
        // Offline after an app update: the earlier revision of the data still serves.
        const earlier = revised && await cache.match(event.request, { ignoreSearch: true });
        if (earlier) return earlier;
        throw error;
      }
      if (res.ok) event.waitUntil(store(cache, event.request, res.clone(), revised));
      return res;
    }),
  );
});

// INVARIANT 3: the SKIP_WAITING message is the ONLY on-demand activation
// path, and the page sends it only from inside a user tap ("Refresh now").
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

// INVARIANT 4: activate claims clients but never force-navigates them; the
// page's controllerchange listener owns reloading (user-accepted only).
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
