import { entryStrongs, type GreekLexiconEntry, type GreekLexiconKind } from './greekLexicon';
import { transliterateGreekProperNoun } from './lxxGlosses';

export const kindLabels: Record<GreekLexiconKind, string> = { shared: 'Both', nt: 'NT', lxx: 'LXX' };

/** One dictionary row: every entry written with the same headword, whatever its part of speech or corpus. */
export interface GreekHeadword {
  id: string;
  kind: GreekLexiconKind;
  lemma: string;
  /** Short meanings, of the commonest entry first; for a name without one, its transliteration. */
  gloss: string;
  /** Whether every entry is a proper noun. */
  name: boolean;
  /** Strong's numbers of the NT entries, e.g. `G1009`. */
  strongs: string[];
  nt: NonNullable<GreekLexiconEntry['nt']>[];
  lxx: GreekLexiconEntry['lxx'];
  headwords: string[];
}

/** Different words that a spelling without accents would confuse; reviewed by hand. */
const DIFFERENT = new Set(`εἶμι εἷς ἕκτος ἦ κάλως νομός ὅρος οὗ ποῦ ὠμός ἄρα ἆρα θέα πότε πῶς τις ὤ καμπή ἄγνος
  Ἄμμων Ἐδνά`.split(/\s+/u));
/** The same word under another capital, breathing or accent class. */
const SAME = new Map([
  ['Ἀββά', 'αββα'], ['χαναναῖος', 'Χαναναῖος'], ['Γαζαρηνός', 'γαζαρηνός'], ['σατανᾶς', 'Σατανᾶς'], ['ἑωσφόρος', 'Ἑωσφόρος'],
  ['Τάρταρος', 'τάρταρος'], ['τίγρις', 'Τίγρις'], ['Φασέκ', 'φάσεκ'], ['εὐπάτωρ', 'Εὐπάτωρ'], ['φιλομήτωρ', 'Φιλομήτωρ'],
  ['ἀριήλ', 'Ἀριήλ'], ['Μαζουρώθ', 'μαζουρώθ'], ['Ἐκκλησιαστής', 'ἐκκλησιαστής'], ['ἀλέξανδρος', 'Ἀλέξανδρος'],
  ['φίλιππος', 'Φίλιππος'], ['νουμήνιος', 'Νουμήνιος'], ['φοινίκη', 'Φοινίκη'], ['μάγδωλος', 'Μάγδωλος'], ['ἀσηρώθ', 'Ἁσηρώθ'],
  ['Ἰεροσολυμίτης', 'Ἱεροσολυμίτης'], ['Ἀρέτας', 'Ἁρέτας'], ['Ἀμάν', 'Ἁμάν'], ['Ἀδάδ', 'Ἁδάδ'], ['Ἀσιήλ', 'Ἁσιήλ'], ['Ἀννών', 'Ἁννών'], ['Ἐμμώρ', 'Ἑμμώρ'],
  ['χάλκεος', 'χαλκοῦς'], ['ἀνάθημα', 'ἀνάθεμα'], ['ὀστοῦν', 'ὀστέον'], ['τὶς', 'τις'],
].map(pair => pair.map(lemma => lemma.normalize('NFC')) as [string, string]));

/** Homonyms that the source numbers itself, and their Strong's numbers. */
const HOMONYMS: Readonly<Record<string, string>> = { 'lxx:verb|ἄπειμι (i)': 'G548', 'lxx:verb|ἄπειμι (ii)': 'G549' };

/** MACULA writes some of the indefinite `τις` with the accent of the question word. */
const RESPELLED: Readonly<Record<string, string>> = { 'nt:G5100:pronoun|τίσ': 'τις' };

/** A headword as printed: `Ἁδασάν (II)`, `γηράσκω/γηράω` and `ια᾽` lose the source's own marks. */
const printed = (lemma: string) =>
  lemma.normalize('NFC').replace(/ \([IV]+\)$/u, '').replace(/\/.*$/u, '').replace(/᾽$/u, '').replace(/o/gu, 'ο').trim();

/**
 * The spelling that variants of a word share. Accent, iota subscript and diaeresis never count.
 * A breathing counts in names only (`Ἀδά`, `Ἅδα`), and a capital always does (`γάζα`, `Γάζα`).
 */
export function headwordKey(lemma: string): string {
  const nfc = printed(lemma).replace(/\([νς]\)$/u, '');
  const word = SAME.get(nfc) ?? nfc;
  if (DIFFERENT.has(word)) return '=' + word;
  const marks = /^\p{Lu}/u.test(word) ? /[\u0300\u0301\u0342\u0345\u0308]/gu : /\p{M}/gu;
  return word.normalize('NFD').replace(marks, '').normalize('NFC');
}

const partsOfSpeech = (entry: GreekLexiconEntry) =>
  [...entry.lxx.map(([id]) => id.slice(4)), ...(entry.nt?.[3].map(id => id.split(':')[2] ?? '') ?? [])]
    .map(key => key.split('|')[0]!);

/** Tagged as a proper noun, or a noun written with a capital (`Ταβέρνη`). */
const isName = (entry: GreekLexiconEntry) => partsOfSpeech(entry).every(pos =>
  pos === 'propernoun' || (pos === 'noun' && /^\p{Lu}/u.test(entry.lemma)));

/** False for a spelling printed without its accent, or with two (`κατάκενόω`). */
const accented = (lemma: string) => lemma.normalize('NFD').match(/[\u0300\u0301\u0342]/gu)?.length === 1;

const lxxCount = (entry: GreekLexiconEntry) =>
  entry.lxx.reduce((sum, [, , , , books]) => Object.values(books).reduce((all, [count]) => all + count, sum), 0);

/** Compared by their first letters, so that `anointing` and `anointment` agree. */
const stems = (gloss: string) => gloss.toLowerCase().match(/[a-z]{3,}/gu)?.map(word => word.slice(0, 5)) ?? [];
const agree = (a: string, b: string) => stems(a).some(stem => stems(b).includes(stem));

/** Up to three glosses, leaving out one that repeats a word of an earlier one. */
function joinGlosses(parts: readonly GreekLexiconEntry[]): string {
  const glosses: string[] = [];
  for (const { gloss } of parts) if (gloss && !glosses.some(known => known === gloss || agree(known, gloss))) glosses.push(gloss);
  return glosses.slice(0, 3).join('; ');
}

/**
 * Split the spellings of one word by Strong's number: two numbers are always two rows. An entry
 * without a number joins the only row there is, else the only one that shares its part of speech
 * or gloss, else it stays a row of its own.
 */
function splitByStrongs(parts: readonly GreekLexiconEntry[]): GreekLexiconEntry[][] {
  const numbered = new Map<string, GreekLexiconEntry[]>();
  const rest: GreekLexiconEntry[] = [];
  for (const part of parts) {
    const number = entryStrongs(part).join() || HOMONYMS[part.id];
    if (!number) rest.push(part);
    else if (numbered.has(number)) numbered.get(number)!.push(part);
    else numbered.set(number, [part]);
  }
  const rows = [...numbered.values()];
  if (rows.length < 2) return [[...rows.flat(), ...rest]];
  const loose: GreekLexiconEntry[] = [];
  for (const part of rest) {
    const only = (test: (known: GreekLexiconEntry) => boolean) => {
      const found = rows.filter(row => row.some(test));
      return found.length === 1 ? found[0] : undefined;
    };
    const row = only(known => entryStrongs(known).length > 0 && partsOfSpeech(known).some(pos => partsOfSpeech(part).includes(pos)))
      ?? only(known => entryStrongs(known).length > 0 && agree(known.gloss, part.gloss));
    (row ?? loose).push(part);
  }
  return loose.length ? [...rows, loose] : rows;
}

/** Entries that are spellings or parts of speech of one word become one row, under its commonest spelling. */
export function groupHeadwords(entries: readonly GreekLexiconEntry[]): GreekHeadword[] {
  const variants = new Map<string, GreekLexiconEntry[]>();
  for (const source of entries) {
    const entry = RESPELLED[source.id] ? { ...source, lemma: RESPELLED[source.id]! } : source;
    const key = headwordKey(entry.lemma);
    const known = variants.get(key);
    if (known) known.push(entry);
    else variants.set(key, [entry]);
  }
  // A name printed without any marks (`Ανανιας`) belongs to the marked one.
  const marked = new Map<string, string>();
  for (const key of variants.keys()) {
    const bare = key.normalize('NFD').replace(/\p{M}/gu, '');
    if (bare !== key.normalize('NFD') && (!marked.has(bare) || variants.get(key)!.some(entry => entry.nt))) marked.set(bare, key);
  }
  for (const [key, parts] of variants) {
    const owner = /^\p{Lu}/u.test(key) && marked.get(key);
    if (!owner) continue;
    variants.get(owner)!.push(...parts);
    variants.delete(key);
  }
  return [...variants.values()].flatMap(splitByStrongs).map(parts => {
    if (parts.length > 1) parts.sort((a, b) => (b.nt?.[0] ?? 0) - (a.nt?.[0] ?? 0) ||
      Number(accented(b.lemma)) - Number(accented(a.lemma)) || lxxCount(b) - lxxCount(a));
    const first = parts[0]!;
    const name = parts.every(isName);
    const nt = parts.flatMap(part => part.nt ? [part.nt] : []);
    const lxx = parts.flatMap(part => part.lxx);
    return {
      id: first.id, lemma: printed(first.lemma), nt, lxx,
      kind: nt.length ? lxx.length ? 'shared' : 'nt' : 'lxx',
      gloss: joinGlosses(parts) || (name ? transliterateGreekProperNoun(printed(first.lemma)) : ''),
      name,
      strongs: [...new Set(parts.flatMap(entryStrongs))],
      headwords: [...new Set(parts.flatMap(part => part.headwords))],
    };
  });
}
