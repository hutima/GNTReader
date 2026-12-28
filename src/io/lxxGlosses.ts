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

const GREEK_TRANSLIT: Record<string, string> = {
  α: 'a', β: 'b', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'e', θ: 'th',
  ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p',
  ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'ph', χ: 'ch', ψ: 'ps', ω: 'o',
};

/** Scholarly Latin transliteration for unglossed Greek proper nouns. */
export function transliterateGreekProperNoun(lemma: string): string {
  const trimmed = lemma.trim();
  const nfd = trimmed.normalize('NFD');
  const roughAtStart = /^[῾ʽ‘]/u.test(trimmed) ||
    /^[\p{Script=Greek}][\p{M}]*\u0314/u.test(nfd) ||
    /^[\p{Script=Greek}][\p{M}]*[\p{Script=Greek}][\p{M}]*\u0314/u.test(nfd);
  const base = nfd
    .replace(/^[῾ʽ‘᾿’ʼ]+/gu, '')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ς/gu, 's');
  let out = roughAtStart ? 'h' : '';
  for (let i = 0; i < base.length; i++) {
    const pair = base.slice(i, i + 2);
    if (pair === 'αι') { out += 'ai'; i++; continue; }
    if (pair === 'ει') { out += 'ei'; i++; continue; }
    if (pair === 'οι') { out += 'oi'; i++; continue; }
    if (pair === 'υι') { out += 'ui'; i++; continue; }
    if (pair === 'αυ') { out += 'au'; i++; continue; }
    if (pair === 'ευ' || pair === 'ηυ') { out += 'eu'; i++; continue; }
    if (pair === 'ου') { out += 'ou'; i++; continue; }
    if (pair === 'γγ') { out += 'ng'; i++; continue; }
    if (pair === 'γκ') { out += 'nk'; i++; continue; }
    if (pair === 'γξ') { out += 'nx'; i++; continue; }
    if (pair === 'γχ') { out += 'nch'; i++; continue; }
    const ch = base[i]!;
    out += GREEK_TRANSLIT[ch] ?? ch;
  }
  return out ? out[0]!.toUpperCase() + out.slice(1) : lemma;
}

export function lxxGlossForToken(token: ReadingToken): string | undefined {
  if (token.sourceId !== LXX_SOURCE || !token.lxxAnnotation || token.lxxAnnotation.confidence === 'low' || !token.lemma || !token.pos) return undefined;
  if (!lxxBookNums.has(token.bookNum)) return undefined;
  const gloss = glossary[greekLexicalKey(token.lemma, token.pos)];
  if (gloss) return gloss;
  if (token.pos === 'propernoun') return transliterateGreekProperNoun(token.lemma);
  return undefined;
}

export function lxxProvisionalGlossForToken(token: ReadingToken): string | undefined {
  if (token.sourceId !== LXX_SOURCE || token.lxxAnnotation?.confidence !== 'low' || !token.lemma || !token.pos) return undefined;
  if (!lxxBookNums.has(token.bookNum)) return undefined;
  const gloss = glossary[greekLexicalKey(token.lemma, token.pos)];
  if (gloss) return gloss;
  if (token.pos === 'propernoun') return transliterateGreekProperNoun(token.lemma);
  return undefined;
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
