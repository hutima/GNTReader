import { accentedGreekLemma } from './greekLexicalKey';
import { entryStrongs, type GreekLexiconEntry, type GreekLexiconKind } from './greekLexicon';

export const kindLabels: Record<GreekLexiconKind, string> = { shared: 'Shared', nt: 'NT only', lxx: 'LXX only' };

/** One dictionary row: every entry written with the same headword, whatever its part of speech or corpus. */
export interface GreekHeadword {
  id: string;
  kind: GreekLexiconKind;
  lemma: string;
  /** Strong's numbers of the NT entries, e.g. `G1009`. */
  strongs: string[];
  nt: NonNullable<GreekLexiconEntry['nt']>[];
  lxx: GreekLexiconEntry['lxx'];
  headwords: string[];
}

const FILLER = new Set(['the', 'and', 'for', 'with', 'from', 'who', 'that', 'one', 'not', 'his', 'her', 'its', 'are', 'was', 'him', 'you', 'them', 'they', 'which']);

/** Accents dropped, breathings kept: `οἰκόνομος` and `οἰκονόμος` agree, `ἐν` and `ἕν` do not. */
const unaccented = (lemma: string) =>
  accentedGreekLemma(lemma).normalize('NFD').replace(/[\u0300\u0301\u0342\u0308]/gu, '').normalize('NFC');

const glossWords = (entry: GreekLexiconEntry) =>
  new Set([...(entry.nt?.[2] ?? []), ...entry.lxx.flatMap(([, , , glosses]) => glosses)]
    .join(' ').toLowerCase().match(/[a-z]{3,}/gu)?.filter(word => !FILLER.has(word)) ?? []);

const partsOfSpeech = (entry: GreekLexiconEntry) =>
  new Set([...entry.lxx.map(([id]) => id.slice(4)), ...(entry.nt?.[3].map(id => id.split(':')[2] ?? '') ?? [])]
    .map(key => key.split('|')[0]!));

const overlap = (a: ReadonlySet<string>, b: ReadonlySet<string>) => [...a].some(item => b.has(item));

function joinVariants(spellings: GreekLexiconEntry[][]): GreekLexiconEntry[][] {
  if (spellings.length === 1) return spellings;
  const groups: { parts: GreekLexiconEntry[]; pos: Set<string>; words: Set<string>; numbered: boolean }[] = [];
  for (const parts of spellings) {
    const pos = new Set(parts.flatMap(part => [...partsOfSpeech(part)]));
    const words = new Set(parts.flatMap(part => [...glossWords(part)]));
    const numbered = parts.some(part => entryStrongs(part).length > 0);
    const same = groups.find(group =>
      !(group.numbered && numbered) && overlap(group.pos, pos) && overlap(group.words, words));
    if (same) {
      same.parts.push(...parts);
      same.numbered ||= numbered;
      for (const item of pos) same.pos.add(item);
      for (const item of words) same.words.add(item);
    } else groups.push({ parts: [...parts], pos, words, numbered });
  }
  return groups.map(group => group.parts);
}

/**
 * Entries with the same headword become one row. A headword that differs only in its accent joins
 * when part of speech and gloss agree and Strong's does not number both, so `τίς` and `τις` stay apart.
 */
export function groupHeadwords(entries: readonly GreekLexiconEntry[]): GreekHeadword[] {
  const exact = new Map<string, GreekLexiconEntry[]>();
  for (const entry of entries) {
    // The capital stays: γάζα is a treasure, Γάζα a city.
    const key = entry.lemma.trim().normalize('NFC');
    const group = exact.get(key);
    if (group) group.push(entry);
    else exact.set(key, [entry]);
  }
  // Only headwords that agree without their accents need the closer look.
  const variants = new Map<string, GreekLexiconEntry[][]>();
  for (const parts of exact.values()) {
    const key = unaccented(parts[0]!.lemma);
    const known = variants.get(key);
    if (known) known.push(parts);
    else variants.set(key, [parts]);
  }
  return [...variants.values()].flatMap(joinVariants).map(parts => {
    parts.sort((a, b) => (b.nt?.[0] ?? 0) - (a.nt?.[0] ?? 0));
    const first = parts[0]!;
    const nt = parts.flatMap(part => part.nt ? [part.nt] : []);
    const lxx = parts.flatMap(part => part.lxx);
    return {
      id: first.id, lemma: first.lemma, nt, lxx,
      kind: nt.length ? lxx.length ? 'shared' : 'nt' : 'lxx',
      strongs: [...new Set(parts.flatMap(entryStrongs))],
      headwords: [...new Set(parts.flatMap(part => part.headwords))],
    };
  });
}
