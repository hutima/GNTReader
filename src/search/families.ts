import type { GreekLexiconKind } from '@/io/greekLexicon';
import { foldAccents, foldGreekSearch } from '@/domain/normalize';
import { askedLetteredStrong } from '@/io/strongs';
import { transliterated } from './transliteration';

/** A dictionary word as the family view needs it. `key` is a `GreekHeadword.id` or a bare Hebrew Strong's number. */
export interface FamilyWord {
  key: string;
  language: 'grc' | 'hbo';
  lemma: string;
  gloss: string;
  strongs: string[];
  /** Uses in each text. */
  counts: { lxx?: number; gnt?: number; hbo?: number };
  name: boolean;
  aramaic?: boolean;
  kind?: GreekLexiconKind;
  translit?: string;
  /** Further English renderings, for the search only. */
  also?: string;
}

/** Words of one root that are close in meaning, the commonest first; or a word that stands alone. */
export interface WordFamily {
  id: string;
  root?: string;
  words: FamilyWord[];
  /** The other words of the root. */
  others: FamilyWord[];
}

/** The words of a root and, for each, the places of the later words close to it in meaning. */
export interface RootWords { root: string; keys: string[]; close: number[][] }

export const totalUses = ({ counts }: FamilyWord) => (counts.lxx ?? 0) + (counts.gnt ?? 0) + (counts.hbo ?? 0);
export const familyUses = ({ words }: WordFamily) => words.reduce((total, word) => total + totalUses(word), 0);

/**
 * Splits every root by meaning: its commonest word heads a family of the words close to it, and so
 * on with what is left. A compound may stand in a family of each of its roots.
 */
export function buildFamilies(words: readonly FamilyWord[], roots: readonly RootWords[]): WordFamily[] {
  const byKey = new Map(words.map((word) => [word.key, word]));
  const placed = new Set<string>();
  /** An index may list the same words under two roots spelled alike. */
  const seen = new Set<string>();
  const families = roots.flatMap(({ root, keys, close }, rootIndex) => {
    const all = keys.flatMap((key, i) => { const word = byKey.get(key); return word ? [{ word, i }] : []; })
      .sort((a, b) => Number(a.word.name) - Number(b.word.name) || totalUses(b.word) - totalUses(a.word));
    const found: WordFamily[] = [];
    for (let rest = all; rest.length > 1;) {
      const [head, ...later] = rest;
      const near = later.filter(({ i }) => close[Math.min(i, head!.i)]!.includes(Math.max(i, head!.i)));
      rest = later.filter((item) => !near.includes(item));
      if (!near.length) continue;
      const family = [head!, ...near];
      const same = family.map(({ word }) => word.key).sort().join();
      if (seen.has(same)) continue;
      seen.add(same);
      for (const { word } of family) placed.add(word.key);
      found.push({
        id: `${rootIndex}:${head!.word.key}`, root,
        words: family.map(({ word }) => word),
        others: all.filter((item) => !family.includes(item)).map(({ word }) => word),
      });
    }
    return found;
  });
  return [...families, ...words.filter(({ key }) => !placed.has(key)).map((word) => ({ id: word.key, words: [word], others: [] }))];
}

const LATIN: Record<string, string> = {
  α: 'a', β: 'b', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'e', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o',
  π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'u', φ: 'ph', χ: 'ch', ψ: 'ps', ω: 'o',
};
/** `λόγος`, `lógos` and `logos` all become `logos`; h at the start, y for υ and the silent letters of `shâlôwm` do not count. */
const latin = (text: string) => foldAccents(text.normalize('NFC').replace(/ç/giu, 's')).toLowerCase().replace(/[α-ω]/gu, (letter) => LATIN[letter] ?? letter)
  .replace(/[^a-z]/gu, '').replace(/ow/gu, 'o').replace(/uw/gu, 'u').replace(/iy/gu, 'i').replace(/ey/gu, 'e').replace(/^h/u, '').replace(/y/gu, 'u').replace(/gg/gu, 'ng');

/** How well a word answers a query: 5 the word itself, 4 its meaning, 3 another rendering, 2 its beginning, 1 the beginning of its meaning. */
function rank(word: FamilyWord, query: string): number {
  const lettered = word.language === 'hbo' ? askedLetteredStrong(query) : undefined;
  if (lettered !== undefined) return word.key === lettered ? 5 : 0;
  const number = /^[gh]?0*(\d+)$/iu.exec(query)?.[1];
  if (number) return word.strongs.some((strong) => strong.slice(1) === number && (!/^[gh]/iu.test(query) || strong[0] === query[0]!.toUpperCase())) ? 5 : 0;
  const script = /[\u0370-\u03ff\u1f00-\u1fff\u0590-\u05ff]/u.test(query);
  const [head, asked] = script
    ? word.language === 'grc' ? [foldGreekSearch(word.lemma), foldGreekSearch(query)] : [foldAccents(word.lemma), foldAccents(query)]
    : [latin(word.translit ?? word.lemma), latin(query)];
  if (asked && head === asked) return 5;
  const plain = (text = '') => ` ${text.toLowerCase().replace(/[^a-z]+/gu, ' ').trim()} `;
  const english = script ? '' : plain(query).trimEnd();
  if (english && plain(word.gloss).includes(`${english} `)) return 4;
  if (english && plain(word.also).includes(`${english} `)) return 3;
  if (asked && head.startsWith(asked)) return 2;
  return english && plain(word.gloss).includes(english) ? 1 : 0;
}

/** Whether `query` is this very word, by its letters or its Strong's number. */
export const isWord = (word: FamilyWord, query: string) => rank(word, query.trim()) === 5;

/** What the matcher of transliterations needs to know of a word. */
export const soundingOf = (word: FamilyWord) => ({
  lemma: word.lemma, translit: word.translit, uses: totalUses(word), name: word.name, meaning: `${word.gloss} ${word.name ? '' : word.also ?? ''}`,
});

/**
 * Finds a family by any of its words; the word itself, if that was asked for, then leads its family.
 * Whole words come before beginnings of words; among them counts how common the word asked for is, or how
 * much of the family has the meaning asked for. A transliteration finds the nearest words first.
 */
export function searchFamilies(families: readonly WordFamily[], query: string): WordFamily[] {
  const asked = query.trim();
  if (!asked) return [...families];
  const near = transliterated([...new Map(families.flatMap(({ words }) => words).map((word) => [word.key, word])).values()], asked, soundingOf).map(({ key }) => key);
  return families.map((family) => {
    const sounding = near.find((key) => family.words.some((word) => word.key === key));
    const ranks = family.words.map((word) => sounding ? word.key === sounding ? 5 : 0 : rank(word, asked));
    const found = Math.max(...ranks);
    const at = found === 5 ? ranks.indexOf(5) : 0;
    const share = ranks.reduce((sum, n) => sum + (n >= 4 ? 1 : n === 3 ? 0.5 : n === found ? 1 : 0), 0) / ranks.length;
    const asWord = family.words.reduce((sum, word, i) => sum + (ranks[i] === 5 ? totalUses(word) : 0), 0);
    const order = sounding ? 200 - near.indexOf(sounding) : (found >= 3 ? 100 : 0) + Math.max(asWord && Math.log(asWord + 2), share * Math.log(familyUses(family) + 2));
    return { found, order, family: at ? { ...family, words: [family.words[at]!, ...family.words.filter((_, i) => i !== at)] } : family };
  })
    .filter(({ found }) => found > 0)
    .sort((a, b) => b.order - a.order || familyUses(b.family) - familyUses(a.family))
    .map(({ family }) => family);
}
