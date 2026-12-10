import { z } from 'zod';
import { foldGreekSearch } from '@/domain/normalize';
import { accentedGreekLemma } from './greekLexicalKey';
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
