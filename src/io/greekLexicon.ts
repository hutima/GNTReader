import { z } from 'zod';
import { foldGreekSearch } from '@/domain/normalize';
import { accentedGreekLemma } from './greekLexicalKey';
import { LXX_BOOKS, LXX_WORKS } from './lxxBooks';
import revisions from './greekLexiconRevision.json';

const ntRef = z.tuple([z.number(), z.number(), z.number()]);
const lxxRef = z.tuple([z.number(), z.string(), z.string()]);
const nt = z.tuple([
  z.number(), z.array(ntRef), z.array(z.string()), z.array(z.string()), z.string().nullable(), z.boolean(),
]);
const lxx = z.tuple([
  z.string(), z.string(), z.enum(['matched', 'unmatched', 'ambiguous']), z.array(z.string()),
  z.record(z.tuple([z.number(), z.array(lxxRef)])),
]);
const shard = z.record(z.tuple([z.string(), nt.nullable(), z.array(lxx)]));

const kinds = ['shared', 'nt', 'lxx'] as const;
export type GreekLexiconKind = (typeof kinds)[number];
type GreekLexiconRow = z.infer<typeof shard>[string];
export interface GreekLexiconEntry {
  id: string;
  kind: GreekLexiconKind;
  lemma: string;
  nt: GreekLexiconRow[1];
  lxx: GreekLexiconRow[2];
  headwords: string[];
}
let cache: Promise<GreekLexiconEntry[]> | undefined;

export function loadGreekLexicon(): Promise<GreekLexiconEntry[]> {
  const base = import.meta.env.BASE_URL.replace(/\/$/u, '');
  cache ??= Promise.all(kinds.map(async kind => {
    const response = await fetch(`${base}/wordstudy/greek-lexicon-v1-${kind}.json?rev=${revisions[kind]}`);
    if (!response.ok) throw new Error('Greek lexicon HTTP ' + response.status);
    return Object.entries(shard.parse(await response.json())).map(([id, [lemma, nt, lxx]]) => ({
      id, kind, lemma, nt, lxx,
      headwords: [...new Set([lemma, ...lxx.map(([, head]) => head),
        ...(nt?.[3].map(sourceId => sourceId.slice(sourceId.indexOf('|') + 1)) ?? [])])],
    }));
  })).then(entries => entries.flat()).catch((error: unknown) => {
    cache = undefined;
    throw error;
  });
  return cache;
}

export function clearGreekLexiconCache(): void {
  cache = undefined;
}

export interface LxxWorkStudyCount {
  work: string;
  bookNum: number;
  bookName: string;
  count: number;
  refs: Array<[chapter: number, chapterLabel: string, verseLabel: string]>;
}

export interface LxxWordStudyMatch {
  entryId: string;
  lemma: string;
  status: 'matched' | 'unmatched' | 'ambiguous';
  totalCount: number;
  works: LxxWorkStudyCount[];
}

function summarizeLxxBooks(
  books: Record<string, [number, Array<[number, string, string]>]>,
): { totalCount: number; works: LxxWorkStudyCount[] } {
  const works: LxxWorkStudyCount[] = [];
  let totalCount = 0;
  for (const [work, [count, refs]] of Object.entries(books)) {
    const meta = LXX_WORKS.find((item) => item.work === work);
    const book = meta ? LXX_BOOKS.find((item) => item.num === meta.bookNum) : undefined;
    if (!book) continue;
    totalCount += count;
    works.push({ work, bookNum: book.num, bookName: book.name, count, refs });
  }
  works.sort((a, b) => b.count - a.count || a.bookNum - b.bookNum);
  return { totalCount, works };
}

export function findLxxWordStudy(entries: GreekLexiconEntry[], lexicalKey: string): LxxWordStudyMatch | null {
  const targetId = `lxx:${lexicalKey}`;
  for (const entry of entries) {
    for (const [id, lemma, status, , books] of entry.lxx) {
      if (id !== targetId) continue;
      const { totalCount, works } = summarizeLxxBooks(books);
      if (!totalCount) return null;
      return { entryId: entry.id, lemma, status, totalCount, works };
    }
  }
  return null;
}

export function findGntLxxMatches(entries: GreekLexiconEntry[], strong: string): LxxWordStudyMatch | null {
  const normalized = strong.replace(/^G/iu, '');
  const prefix = `nt:G${normalized}:`;
  const exactId = `nt:G${normalized}`;
  const entry = entries.find(
    (item) =>
      item.kind === 'shared' &&
      item.lxx.length > 0 &&
      (item.id === exactId || item.nt?.[3].some((src) => src.startsWith(prefix))),
  );
  if (!entry) return null;
  const merged = new Map<string, [number, Array<[number, string, string]>]>();
  for (const [, , , , books] of entry.lxx) {
    for (const [work, [count, refs]] of Object.entries(books)) {
      const existing = merged.get(work);
      if (existing) {
        existing[0] += count;
        for (const ref of refs) {
          if (!existing[1].some((r) => r[0] === ref[0] && r[1] === ref[1] && r[2] === ref[2])) {
            existing[1].push(ref);
          }
        }
      } else {
        merged.set(work, [count, [...refs]]);
      }
    }
  }
  const { totalCount, works } = summarizeLxxBooks(Object.fromEntries(merged));
  if (!totalCount) return null;
  return { entryId: entry.id, lemma: entry.lemma, status: 'matched', totalCount, works };
}

export function searchGreekLexicon(entries: GreekLexiconEntry[], query: string, kind: GreekLexiconKind | 'all') {
  const folded = foldGreekSearch(query.trim());
  const accented = accentedGreekLemma(query);
  return entries.flatMap(entry => {
    if (kind !== 'all' && kind !== entry.kind) return [];
    if (!folded) return [{ entry, rank: 1 }];
    const rank = Math.max(...entry.headwords.map(headword => {
      const head = foldGreekSearch(headword);
      if (accentedGreekLemma(headword) === accented) return 3;
      if (head === folded) return 2;
      return head.startsWith(folded) ? 1 : 0;
    }));
    return rank ? [{ entry, rank }] : [];
  }).sort((a, b) => b.rank - a.rank ||
    a.entry.lemma.localeCompare(b.entry.lemma, 'el') || a.entry.id.localeCompare(b.entry.id))
    .map(({ entry }) => entry);
}
