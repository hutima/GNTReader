import type { ReadingToken } from '@/domain/schema';
import type { BsbPair } from './bsbInterlinear';

/**
 * Finds the reader's word behind a word of the BSB's original text. The two
 * editions differ in spellings, variants and (in places) verse numbers, so the
 * BSB verse is aligned against the whole chapter rather than looked up by number.
 */

interface Word {
  verse: number;
  text: string;
  tokens: ReadingToken[];
}

const MAIN_POS = new Set(['noun', 'propernoun', 'verb', 'participle', 'infinitive', 'adjective', 'numeral', 'adverb', 'pronoun']);

function normalise(word: string, hebrew: boolean): string {
  const bare = word.normalize('NFD');
  return hebrew ? bare.replace(/[^א-ת]/gu, '') : bare.replace(/\P{L}/gu, '').toLowerCase().replace(/ς/gu, 'σ');
}

/** The BSB verse's original words in their own order, indexed by place - 1. */
export function bsbOriginalWords(pairs: BsbPair[]): string[] {
  const words: string[] = [];
  for (const [, original, ...places] of pairs) {
    // Split on the plain space only: a no-break space joins the parts of one word.
    original.split(' ').forEach((word, i) => { words[places[i]! - 1] = word; });
  }
  return words;
}

function writtenWords(tokens: ReadingToken[], hebrew: boolean): Word[] {
  const groups = new Map<string, ReadingToken[]>();
  for (const token of tokens) {
    // Swete's verse 1a has the number 1 too.
    const key = `${token.lxxAnnotation?.verseLabel ?? token.verse}!${token.wordIndex}`;
    const group = groups.get(key);
    if (group) group.push(token);
    else groups.set(key, [token]);
  }
  return [...groups.values()].map((group) => {
    group.sort((a, b) => a.subIndex - b.subIndex);
    return { verse: group[0]!.verse, text: normalise(group.map((t) => t.surface).join(''), hebrew), tokens: group };
  });
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length]!;
}

/** The same word spelled differently: elision, movable nu, plene spelling and the like. */
function sameWord(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const long = Math.max(a.length, b.length);
  if (Math.abs(a.length - b.length) === 1 && (a.startsWith(b) || b.startsWith(a))) return true;
  return 1 - editDistance(a, b) / long >= 0.6;
}

/** Best alignment of the whole verse with any stretch of the chapter: for each verse word, a chapter index or -1. */
function align(verseWords: string[], words: Word[], verse: number): number[] {
  const n = verseWords.length;
  const m = words.length;
  const width = m + 1;
  const from = new Uint8Array((n + 1) * width); // 1 diagonal, 2 verse word unmatched, 3 chapter word skipped
  let previous = new Array<number>(width).fill(0);
  for (let i = 1; i <= n; i++) {
    const row = [-i];
    from[i * width] = 2;
    for (let j = 1; j <= m; j++) {
      const word = words[j - 1]!;
      const match = verseWords[i - 1] === word.text ? 2 + (word.verse === verse ? 0.1 : 0) : -1;
      let score = previous[j - 1]! + match;
      let step = 1;
      if (previous[j]! - 1 > score) { score = previous[j]! - 1; step = 2; }
      if (row[j - 1]! - 1 > score) { score = row[j - 1]! - 1; step = 3; }
      row[j] = score;
      from[i * width + j] = step;
    }
    previous = row;
  }
  let j = previous.reduce((best, score, k) => (score > previous[best]! ? k : best), 0);
  const aligned = new Array<number>(n).fill(-1);
  for (let i = n; i > 0;) {
    const step = from[i * width + j];
    if (step === 1) aligned[--i] = --j;
    else if (step === 2) i--;
    else j--;
  }
  return aligned;
}

/** The morpheme to show for a written word: not its article, conjunction or preposition. */
function mainToken(tokens: ReadingToken[]): ReadingToken {
  return tokens.find((t) => t.pos && MAIN_POS.has(t.pos)) ?? tokens[0]!;
}

/** The token for the word at `place` (from 1) of a BSB verse, or undefined if the chapter does not hold it. */
export function findBsbToken(pairs: BsbPair[], verse: number, place: number, tokens: ReadingToken[]): ReadingToken | undefined {
  if (!tokens.length) return undefined;
  const hebrew = tokens[0]!.language === 'hbo';
  const verseWords = bsbOriginalWords(pairs).map((word) => normalise(word, hebrew));
  const target = place - 1;
  if (!verseWords[target]) return undefined;
  const words = writtenWords(tokens, hebrew);
  const aligned = align(verseWords, words, verse);
  const matches = (i: number) => aligned[i]! >= 0 && sameWord(verseWords[i]!, words[aligned[i]!]!.text);
  if (verseWords.filter((_, i) => matches(i)).length * 2 < verseWords.length) return undefined;
  if (matches(target)) return mainToken(words[aligned[target]!]!.tokens);
  // Editions sometimes order words differently: take the nearest equal word of the matched stretch.
  const used = new Set(aligned.filter((_, i) => matches(i)));
  const inStretch = aligned.filter((index) => index >= 0);
  const first = Math.min(...inStretch) - 2;
  const last = Math.max(...inStretch) + 2;
  const near = aligned.slice(0, target).reverse().find((index) => index >= 0) ?? first;
  let best = -1;
  words.forEach((word, index) => {
    if (index < first || index > last || used.has(index) || word.text !== verseWords[target]) return;
    if (best < 0 || Math.abs(index - near) < Math.abs(best - near)) best = index;
  });
  return best < 0 ? undefined : mainToken(words[best]!.tokens);
}

/**
 * English and Hebrew chapter breaks differ in places (Genesis 31:55 is 32:1,
 * Joel, Malachi 4), so the neighbouring chapters are tried too.
 */
export async function lookupBsbToken(
  pairs: BsbPair[],
  chapter: number,
  verse: number,
  place: number,
  load: (chapter: number) => Promise<ReadingToken[]>,
): Promise<ReadingToken | undefined> {
  for (const candidate of [chapter, chapter + 1, chapter - 1]) {
    let tokens: ReadingToken[];
    try {
      tokens = await load(candidate);
    } catch {
      continue; // no such chapter, or not available offline
    }
    const token = findBsbToken(pairs, verse, place, tokens);
    if (token) return token;
  }
  return undefined;
}
