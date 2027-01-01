import { foldAccents } from '@/domain/normalize';

/**
 * Finds the word that a transliteration means, however it is spelled: `hesed`, `chesed` and `khesed`
 * for חֶסֶד, `tzedakah` for `tsᵉdâqâh`, `psyche` or `psuche` for ψυχή. Spellings are cut into sounds,
 * and sounds that the usual systems write alike cost little to exchange.
 */
export interface Sounding {
  lemma: string;
  /** A printed transliteration; without one the Greek lemma is spelled out. */
  translit?: string;
  /** How often the word occurs: of two words as near, the commoner comes first. */
  uses?: number;
}

const GREEK: Record<string, string> = {
  α: 'a', β: 'b', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'e', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o',
  π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'u', φ: 'ph', χ: 'ch', ψ: 'ps', ω: 'o',
};

function spellOut(lemma: string): string {
  const rough = lemma.normalize('NFD').slice(0, 4).includes('\u0314');
  const plain = foldAccents(lemma).toLowerCase().replace(/γ(?=[γκξχ])/gu, 'ν').replace(/[α-ω]/gu, (letter) => GREEK[letter] ?? letter);
  return rough ? plain.startsWith('r') ? `rh${plain.slice(1)}` : `h${plain}` : plain;
}

/** One letter for each sound: X is ch or kh, W is sh, Z is ts or tz, T is th. */
function sounds(spelling: string): string {
  return foldAccents(spelling.normalize('NFC').toLowerCase()
    .replace(/[ʼʻ’‘'`ʾʿ-]/gu, '').replace(/ᵉ/gu, 'e').replace(/ḥ|ḫ/gu, 'ch').replace(/ṣ/gu, 'ts').replace(/š/gu, 'sh').replace(/ç/gu, 's'))
    .replace(/[^a-z]/gu, '').replace(/^ya?h[vw]e?h$/u, 'yehovah')
    .replace(/([b-df-hj-np-tv-z])\1/gu, '$1')
    .replace(/ow(?![aeiou])/gu, 'o').replace(/uw/gu, 'u').replace(/iy/gu, 'i').replace(/ey(?![aeiou])/gu, 'e')
    .replace(/tch/gu, 'X').replace(/sch|sh/gu, 'W').replace(/ch|kh/gu, 'X').replace(/ts|tz/gu, 'Z').replace(/th/gu, 'T')
    .replace(/ph/gu, 'f').replace(/bh/gu, 'v').replace(/gh/gu, 'g').replace(/dh/gu, 'd').replace(/rh/gu, 'r').replace(/ks/gu, 'x')
    .replace(/[cq]/gu, 'k').replace(/j/gu, 'y').replace(/oo/gu, 'u').replace(/ee/gu, 'i').replace(/aa/gu, 'a')
    .replace(/(.)\1/gu, '$1');
}

const ALIKE = new Map<string, number>();
for (const [pair, cost] of Object.entries({
  Xh: 0.15, Xk: 0.3, Ws: 0.35, WX: 0.6, Zz: 0.3, Zs: 0.35, sz: 0.5, tT: 0.05, td: 0.6, Td: 0.6, Ts: 0.5, pf: 0.2, pb: 0.6, bv: 0.15, vw: 0.05, bw: 0.4, fv: 0.5, uv: 0.2, uw: 0.2, ow: 0.3,
  kg: 0.6, iy: 0.1, uy: 0.05, ou: 0.2, ei: 0.25, ae: 0.25, ao: 0.35, ey: 0.3, ai: 0.5, iu: 0.35, eo: 0.4, eu: 0.4, au: 0.5, mn: 0.6,
})) {
  ALIKE.set(pair, cost);
  ALIKE.set(pair[1]! + pair[0]!, cost);
}
const exchange = (a: string, b: string) => a === b ? 0 : ALIKE.get(a + b) ?? 1;
/** What it costs to leave a sound out: little for a short e or a silent h. */
const omit = (word: string, at: number) => {
  const sound = word[at]!;
  if (sound === 'h') return at === word.length - 1 || at === 0 ? 0.15 : 0.35;
  if (sound === 'e') return 0.25;
  return /[aiouyw]/u.test(sound) ? 0.4 : 1;
};

function distance(a: string, b: string, limit: number): number {
  let row = [0];
  for (let j = 0; j < b.length; j++) row.push(row[j]! + omit(b, j));
  for (let i = 0; i < a.length; i++) {
    const next = [row[0]! + omit(a, i)];
    for (let j = 0; j < b.length; j++) {
      next.push(Math.min(row[j]! + exchange(a[i]!, b[j]!), row[j + 1]! + omit(a, i), next[j]! + omit(b, j)));
    }
    if (Math.min(...next) > limit) return Infinity;
    row = next;
  }
  return row[b.length]!;
}

const known = new Map<string, string>();
function soundsOf({ lemma, translit }: Sounding): string {
  const spelling = translit ?? lemma;
  let found = known.get(spelling);
  if (found === undefined) known.set(spelling, found = sounds(translit ?? spellOut(lemma)));
  return found;
}

/** One word in Latin letters, so perhaps a transliteration. */
export const isLatinWord = (text: string) => /^\p{Script=Latin}[\p{Script=Latin}\p{M}ʼʻ’‘'`ʾʿ-]+$/u.test(text.trim());

interface Near<T> { word: T; far: number }

function nearest<T>(words: readonly T[], query: string, soundingOf: (word: T) => Sounding): Near<T>[] {
  const asked = sounds(query);
  if (asked.length < 2) return [];
  const limit = Math.min(1.6, asked.length * 0.22);
  return words.flatMap((word) => {
    const sounding = soundingOf(word);
    const far = distance(asked, soundsOf(sounding), limit);
    return far <= limit ? [{ word, far, order: far - Math.log10((sounding.uses ?? 0) + 1) * 0.12 }] : [];
  }).sort((a, b) => a.order - b.order);
}

/** Words that `query` sounds like, nearest first; none if nothing is near. */
export const closestWords = <T>(words: readonly T[], query: string, soundingOf: (word: T) => Sounding, max = 5): T[] =>
  isLatinWord(query) ? nearest(words, query, soundingOf).slice(0, max).map(({ word }) => word) : [];

const hasWord = (meaning: string | undefined, query: string) =>
  ` ${(meaning ?? '').toLowerCase().replace(/[^a-z]+/gu, ' ')} `.includes(` ${query.trim().toLowerCase()} `);

/** From this on, a name in English is taken for the word itself: `chesed`, `adam`, but not `peter`. */
const SAME_SOUND = 0.2;

/**
 * The words that `query` transliterates, nearest first; none if it is English, which the meanings of
 * the same words tell.
 */
export function transliterated<T>(words: readonly T[], query: string, soundingOf: (word: T) => Sounding & { meaning?: string; name?: boolean }, max = 5): T[] {
  if (!isLatinWord(query)) return [];
  const english = words.map(soundingOf).filter(({ meaning }) => hasWord(meaning, query));
  if (english.some(({ name }) => !name)) return [];
  const near = nearest(words, query, soundingOf);
  return english.length && !(near[0] && near[0].far <= SAME_SOUND) ? [] : near.slice(0, max).map(({ word }) => word);
}

/** Puts the words that a transliteration means before the other results. */
export function withTransliterated<T>(results: T[], words: readonly T[], query: string, soundingOf: (word: T) => Sounding & { meaning?: string; name?: boolean }): T[] {
  const near = transliterated(words, query, soundingOf);
  return near.length ? [...near, ...results.filter((word) => !near.includes(word))] : results;
}
