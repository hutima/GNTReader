import silentStems from './hebrewSilentStems.json';

/**
 * MACULA Hebrew divides the English of a written word over its parts from left to right: מַלְכָּ|א is
 * "the | king", אֲב|וּךְ "of | your.father", יַּנִּחֵ֣|הוּ "he | put.him". The ending then has the meaning and
 * the word itself has "the" or "of". This module puts each English word back at the part it
 * translates. It uses only the words of the source; a word already at its place does not move.
 */

/** One part (`<w>`) of a written word, as the source has it. */
export interface GlossPart {
  /** `class` of the source: noun, verb, prep, art, pron, x … */
  kind: string;
  type?: string;
  /** Bare or padded Strong's number of the source ("0002"). */
  strong?: string;
  gloss: string;
  /** The plain translation of the part, for a word that the gloss leaves empty. */
  english?: string;
}

/** English words without a meaning of their own; an ending that has any other word took it from its stem. */
const FUNCTION_WORDS = new Set((
  'the a an of to and in on at by for from with as like upon into unto against over before after toward towards among between ' +
  'i me my mine myself you your yours yourself yourselves he him his himself she her hers herself it its itself ' +
  'we us our ours ourselves they them their theirs themselves own one ones'
).split(' '));

const PRONOUNS = new Set((
  'me my mine myself i you your yours yourself yourselves he him his himself she her hers herself it its itself ' +
  'we us our ours ourselves they them their theirs themselves'
).split(' '));
const POSSESSIVES = new Set('my your his her its our their'.split(' '));
/** They go with the pronoun of an ending: "to.me", "of.them". */
const LINKS = new Set('to for from of with in on upon against at by into over before after about concerning toward towards'.split(' '));

const STEMS = new Set(['noun', 'verb', 'adj', 'num']);
const PREFIXES = new Set(['cj', 'prep', 'art', 'rel', 'ptcl']);

/** Prepositions of two words that the source cuts in two: "according | to.our.likeness". */
const TWO_WORDS = new Set((
  'according.to because.of just.as some.of any.of apart.from corresponding.to instead.of next.to out.of away.from ' +
  'close.to each.of none.of more.than rather.than'
).split(' '));

const wordsOf = (gloss: string) => gloss.split('.').filter(Boolean);
/** "(the)" and "[the]" count as "the". */
const plain = (word: string) => word.toLowerCase().replace(/[^\p{L}’'-]/gu, '');
const AUXILIARIES = new Set('is are was were be been am will shall'.split(' '));
const hasMeaning = (words: string[], auxiliariesToo = false) => words.some((word) => {
  const w = plain(word);
  return w !== '' && !FUNCTION_WORDS.has(w) && !(auxiliariesToo && AUXILIARIES.has(w));
});

/** `findLastIndex` is missing in iOS before 15.4. */
function lastIndex(words: readonly string[], test: (word: string) => boolean): number {
  let at = words.length - 1;
  while (at >= 0 && !test(words[at]!)) at--;
  return at;
}

type Ending = 'article' | 'pronoun' | 'direction' | 'silent';

function endingOf({ kind, type }: GlossPart): Ending | undefined {
  if (type === 'directional he') return 'direction';
  if (type?.startsWith('paragogic')) return 'silent';
  if (type === 'pronominal' || kind === 'pron') return 'pronoun';
  return kind === 'art' ? 'article' : undefined;
}

/** Takes the words of `own` out of the first part that has them, and returns them. */
function take(parts: string[][], order: number[], find: (words: string[]) => [from: number, count: number] | undefined): string[] {
  for (const i of order) {
    const at = find(parts[i]!);
    if (at) return parts[i]!.splice(...at);
  }
  return [];
}

const findWord = (test: (word: string) => boolean, last = false) => (words: string[]): [number, number] | undefined => {
  const at = last ? lastIndex(words.map(plain), test) : words.map(plain).findIndex(test);
  return at < 0 ? undefined : [at, 1];
};

/** A pronoun with "own" after it or a preposition before it. */
const findPronoun = (possessive: boolean) => (words: string[]): [number, number] | undefined => {
  // "[it]" is not in the original.
  const all = words.map((word) => (word.startsWith('[') ? '' : plain(word)));
  let at = possessive ? all.findIndex((word) => POSSESSIVES.has(word)) : -1;
  if (at >= 0) return [at, all[at + 1] === 'own' ? 2 : 1];
  at = lastIndex(all, (word) => PRONOUNS.has(word));
  if (at < 0) return undefined;
  const link = at > 0 && LINKS.has(all[at - 1]!);
  return link ? [at - 1, 2] : [at, 1];
};

/** A bracket that opens in one part and closes in the next: "[will | be].in.mouth". */
const opensOnly = (words: string[]) => {
  const text = words.join('.');
  return text.lastIndexOf('[') > text.lastIndexOf(']');
};

const same = (a: string, b: string) => plain(a).replace(/s$/u, '') === plain(b).replace(/s$/u, '');

/** Meaning that an English idiom leaves out: לִ|פְנֵי is "before | (face)". Brackets as the source has in "(the)". */
const SILENT_STEMS: Readonly<Record<string, string>> = silentStems;

function bareStrong(strong: string | undefined): string {
  return (strong ?? '').replace(/^0+/u, '').replace(/[a-z]$/u, '');
}

/** Moves the words of an ending back from its stem, and those of the stem back from its ending. */
function placeEnding(parts: readonly GlossPart[], words: string[][]): void {
  const last = parts.length - 1;
  const ending = last > 0 ? endingOf(parts[last]!) : undefined;
  const stem = last - 1;
  if (!ending || PREFIXES.has(parts[stem]!.kind)) return;
  const verb = parts[stem]!.kind === 'verb';
  const stemHas = hasMeaning(words[stem]!);
  // "father | [is].your" is in order; "he | will.be" is not.
  if (!hasMeaning(words[last]!, !verb || stemHas)) return;
  if (stemHas && words[last]!.every((word) => words[stem]!.some((other) => same(word, other)))) {
    if (ending === 'article') words[last] = ['(the)'];
    return;
  }

  const before = Array.from({ length: stem }, (_, i) => stem - 1 - i);
  const length = words[last]!.length;
  let own: string[] = [];
  /** "loyalty | his.covenant" is "his covenant loyalty": the words after the pronoun stand before the stem. */
  let ahead = false;
  if (ending === 'direction') {
    own = take(words, [stem, ...before, last], findWord((word) => ['to', 'toward', 'towards', 'into'].includes(word)));
  } else if (ending === 'pronoun') {
    const finite = verb && !/^(infinitive|participle)/u.test(parts[stem]!.type ?? '');
    ahead = !verb && stemHas && POSSESSIVES.has(plain(words[last]![0]!));
    // The pronoun before a finite verb is its subject, not the ending.
    own = take(words, finite ? [last] : [last, stem, ...before], findPronoun(!verb));
    if (own.length && words[last]!.length === length && plain(words[stem]![0] ?? '') === 'own') own.push(words[stem]!.shift()!);
  }
  if (ending === 'article' || (!own.length && (parts[last]!.kind === 'art' || parts[last]!.type === 'definite article'))) {
    own = take(words, [stem, last], findWord((word) => word === 'the', true));
    if (!own.length) own = ['(the)'];
  }
  // A gloss with a space is the plain translation, put where the source had no word.
  const stemWords = words[stem]!.filter((word) => !word.includes(' ') || !verb);
  const rest = words[last]!.filter((word) => !stemWords.some((other) => same(word, other) && hasMeaning([word])));
  words[stem] = ahead ? [...rest, ...stemWords] : [...stemWords, ...rest];
  words[last] = own;
}

/** Moves the words between a prefix and the part after it. */
function placePrefix({ kind }: GlossPart, prefix: string[], after: GlossPart, stem: string[]): void {
  if (!PREFIXES.has(kind)) return;
  // לֵ|אמֹר before a quotation: "(cmp) | ".
  if (prefix.join() === '(cmp)' && !stem.length) { prefix.splice(0, 1, '(to)'); return; }
  const isStem = STEMS.has(after.kind) || after.kind === 'adv';
  if (!isStem && after.kind !== 'prep') return;
  const shift = () => prefix.push(stem.shift()!);
  if (prefix.length && opensOnly(prefix)) {
    while (stem.length > 1 && opensOnly(prefix)) shift();
    while (kind === 'prep' && stem.length > 1 && (LINKS.has(plain(stem[0]!)) || plain(stem[0]!) === 'the')) shift();
  }
  if (stem.length && isStem && TWO_WORDS.has([...prefix.slice(-1), stem[0]!].map(plain).join('.'))) shift();
  if (!prefix.length && stem.length > 1 && hasMeaning(stem)) {
    const first = plain(stem[0]!);
    if (kind === 'art' ? first === 'the' : kind === 'cj' ? first === 'and' : kind === 'prep' && LINKS.has(first)) shift();
  }
  if (!isStem) return;
  // "the.burnt | offering", "[who].came | out", "(into).forced | labor".
  const keeps = kind === 'art' || (kind === 'prep' && prefix[0]?.startsWith('('));
  const own = lastIndex(prefix, (word) => /[\])]$/u.test(word) || plain(word) === 'the' || LINKS.has(plain(word))) + 1;
  if (keeps && own > 0 && hasMeaning(prefix.slice(own))) stem.unshift(...prefix.splice(own));
  // "making | " for לַ|עֲשׂוֹת.
  if (kind === 'prep' && after.kind === 'verb' && !stem.length && hasMeaning(prefix)) stem.push(...prefix.splice(0));
}

/** The glosses of the parts of one written word, each at the part it translates. */
export function placeGlosses(parts: readonly GlossPart[]): string[] {
  const words = parts.map(({ gloss }) => wordsOf(gloss));
  placeEnding(parts, words);
  for (let i = 1; i < parts.length; i++) placePrefix(parts[i - 1]!, words[i - 1]!, parts[i]!, words[i]!);
  return parts.map(({ kind, strong, english }, i) =>
    words[i]!.join('.') || (STEMS.has(kind) ? SILENT_STEMS[bareStrong(strong)] ?? english : undefined) || '');
}
