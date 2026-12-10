import type { ReadingToken } from '@/domain/schema';
import { greekLexicalKey } from './greekLexicalKey';
import { LXX_SOURCE } from './lxxBooks';
import data from './lxxCrosswalkData.json';

type NtVerse = [bookNum: number, chapter: number, verse: number];
type NtLexeme = [lemma: string, unified: string, count: number, refs: NtVerse[], strongFamily?: string[] | null, reviewedOccurrences?: boolean];

const matches: Readonly<Record<string, string>> = data.matches;
const targets = data.targets as unknown as Readonly<Record<string, NtLexeme>>;

export function ntLexemeForLxxToken(token: ReadingToken) {
  if (token.sourceId !== LXX_SOURCE || !token.lxxAnnotation ||
      token.lxxAnnotation.confidence === 'low' || !token.lemma || !token.pos) return undefined;
  const strong = matches[greekLexicalKey(token.lemma, token.pos)];
  const target = strong && targets[strong];
  if (!target) return undefined;
  const [lemma, unified, count, refs, strongFamily, reviewedOccurrences] = target;
  return { lemma, strong, unified, count, refs, strongFamily: strongFamily ?? undefined, reviewedOccurrences };
}
