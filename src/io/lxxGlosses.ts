import type { ReadingToken } from '@/domain/schema';
import { greekLexicalKey } from './greekLexicalKey';
import corpusGlossary from './lxx-glosses/corpus.json';
import corpusSources from './lxx-glosses/sources.json';
import editorial from './lxxEditorialGlosses.json';
import { LXX_SOURCE, LXX_WORKS } from './lxxBooks';

// Compact deduplicated dictionary glosses generated from STEPBible TBESG,
// Open LXX (CC0), and project editorial entries across all accessible Swete works.
const editorialGlosses: Readonly<Partial<Record<string, string>>> = editorial;
const glossary: Readonly<Partial<Record<string, string>>> = corpusGlossary;
const lxxBookNums = new Set(LXX_WORKS.map(entry => entry.bookNum));

export type LxxGlossSource = 'editorial' | 'tbesg' | 'openlxx';

const sourceMap = new Map<string, LxxGlossSource>();
const corpusKeys = Object.keys(corpusGlossary);
const sourceString = corpusSources as string;
for (let i = 0; i < corpusKeys.length; i++) {
  const code = sourceString[i];
  sourceMap.set(corpusKeys[i]!, code === 'e' ? 'editorial' : code === 'o' ? 'openlxx' : 'tbesg');
}

export const LXX_GLOSS_SOURCE_URL = 'https://stepbible.github.io/STEPBible-Data/';
export const OPEN_LXX_GLOSS_SOURCE_URL = 'https://openlxx.org/data/';

export function lxxGlossForToken(token: ReadingToken): string | undefined {
  if (token.sourceId !== LXX_SOURCE || !token.lxxAnnotation || token.lxxAnnotation.confidence === 'low' || !token.lemma || !token.pos) return undefined;
  if (!lxxBookNums.has(token.bookNum)) return undefined;
  return glossary[greekLexicalKey(token.lemma, token.pos)];
}

export function lxxProvisionalGlossForToken(token: ReadingToken): string | undefined {
  if (token.sourceId !== LXX_SOURCE || token.lxxAnnotation?.confidence !== 'low' || !token.lemma || !token.pos) return undefined;
  if (!lxxBookNums.has(token.bookNum)) return undefined;
  return glossary[greekLexicalKey(token.lemma, token.pos)];
}

export function lxxGlossSource(key: string): LxxGlossSource | undefined {
  if (Object.prototype.hasOwnProperty.call(editorialGlosses, key)) return 'editorial';
  return sourceMap.get(key);
}

export function isEditorialLxxGloss(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(editorialGlosses, key);
}

const representative: Readonly<Partial<Record<string, string>>> = {
  'verb|εὐλογέω': 'to bless',
  'verb|καταβάλλω': 'to throw down',
  'verb|καταβαίνω': 'to go down',
  'verb|ἐκφέρω': 'to carry out',
  'verb|ἐπιπίπτω': 'to fall upon',
  'verb|ἐπιτίθημι': 'to lay on',
};

export function inlineLxxGlossForToken(token: ReadingToken): string | undefined {
  const gloss = lxxGlossForToken(token);
  if (!gloss || !token.lemma || !token.pos) return;
  return representative[greekLexicalKey(token.lemma, token.pos)] ?? gloss.split(/[/;]/u, 1)[0]?.trim();
}

export function inlineLxxProvisionalGlossForToken(token: ReadingToken): string | undefined {
  const gloss = lxxProvisionalGlossForToken(token);
  if (!gloss || !token.lemma || !token.pos) return;
  return representative[greekLexicalKey(token.lemma, token.pos)] ?? gloss.split(/[/;]/u, 1)[0]?.trim();
}
