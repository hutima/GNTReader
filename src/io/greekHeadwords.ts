import { entryStrongs, loadGreekLexicon, type GreekLexiconEntry, type GreekLexiconKind } from './greekLexicon';
import { transliterateGreekProperNoun } from './lxxGlosses';
import differentSenses from './lxxNtSenses.json';

export const kindLabels: Record<GreekLexiconKind, string> = { shared: 'Both', nt: 'NT', lxx: 'LXX' };

/** One dictionary row: every entry written with the same headword, whatever its part of speech or corpus. */
export interface GreekHeadword {
  id: string;
  /** Ids of the lexicon entries in this row. */
  members: string[];
  kind: GreekLexiconKind;
  lemma: string;
  /** Short meanings, of the commonest entry first; for a name without one, its transliteration. */
  gloss: string;
  /** For a word that means something else in the older text (`δύναμις`, army and power): one definition for each. */
  senses?: { lxx: string; nt: string };
  /** Whether every entry is a proper noun. */
  name: boolean;
  /** Strong's numbers of the NT entries, e.g. `G1009`. */
  strongs: string[];
  nt: NonNullable<GreekLexiconEntry['nt']>[];
  lxx: GreekLexiconEntry['lxx'];
  headwords: string[];
}

/** Reviewed by a model against the verses; near-synonyms and words with one meaning are left out on purpose. */
const SENSES = new Map(Object.entries(differentSenses).map(([key, [lxx, nt]]) => [key.normalize('NFC'), { lxx: lxx!, nt: nt! }]));

/** Different words that a spelling without accents would confuse; reviewed by hand. */
const DIFFERENT = new Set(`εἶμι εἷς ἕκτος ἦ κάλως νομός ὅρος οὗ ποῦ ὠμός ἄρα ἆρα θέα πότε πῶς τις ὤ καμπή ἄγνος
  Ἄμμων Ἐδνά Ἄιν ἀρτός ὥς Σαμαρειά Ἀραβιά`.split(/\s+/u));
/** The same word under another capital, breathing or accent class. */
const SAME = new Map([
  ['Ἀββά', 'αββα'], ['χαναναῖος', 'Χαναναῖος'], ['Γαζαρηνός', 'γαζαρηνός'], ['σατανᾶς', 'Σατανᾶς'], ['ἑωσφόρος', 'Ἑωσφόρος'],
  ['Τάρταρος', 'τάρταρος'], ['τίγρις', 'Τίγρις'], ['Φασέκ', 'φάσεκ'], ['εὐπάτωρ', 'Εὐπάτωρ'], ['φιλομήτωρ', 'Φιλομήτωρ'],
  ['ἀριήλ', 'Ἀριήλ'], ['Μαζουρώθ', 'μαζουρώθ'], ['Ἐκκλησιαστής', 'ἐκκλησιαστής'], ['ἀλέξανδρος', 'Ἀλέξανδρος'],
  ['φίλιππος', 'Φίλιππος'], ['νουμήνιος', 'Νουμήνιος'], ['φοινίκη', 'Φοινίκη'], ['μάγδωλος', 'Μάγδωλος'], ['ἀσηρώθ', 'Ἁσηρώθ'],
  ['Ἰεροσολυμίτης', 'Ἱεροσολυμίτης'], ['Ἀρέτας', 'Ἁρέτας'], ['Ἀμάν', 'Ἁμάν'], ['Ἀδάδ', 'Ἁδάδ'], ['Ἀσιήλ', 'Ἁσιήλ'], ['Ἀννών', 'Ἁννών'], ['Ἐμμώρ', 'Ἑμμώρ'],
  ['χάλκεος', 'χαλκοῦς'], ['ἀνάθημα', 'ἀνάθεμα'], ['ὀστοῦν', 'ὀστέον'], ['τὶς', 'τις'],
  // A title, or a place named with an ordinary word (`Οἶκος θεοῦ`).
  ['σαβαώθ', 'Σαβαώθ'], ['Χριστός', 'χριστός'], ['Δίδυμος', 'δίδυμος'], ['Ἐπιφανής', 'ἐπιφανής'], ['Λιμήν', 'λιμήν'], ['Ἐλαιῶν', 'ἐλαιών'],
  ['Ἀδικία', 'ἀδικία'], ['Βάλανος', 'βάλανος'], ['Βουνός', 'βουνός'], ['Εἶδος', 'εἶδος'], ['Μισθός', 'μισθός'], ['Οἶκος', 'οἶκος'],
  ['Παρεμβολή', 'παρεμβολή'], ['Πένθος', 'πένθος'], ['Σύγχυσις', 'σύγχυσις'], ['Φρέαρ', 'φρέαρ'],
  // ει or ι, and one consonant or two.
  ['δανίζω', 'δανείζω'], ['δανειστής', 'δανιστής'], ['εἰδώλιον', 'εἰδωλεῖον'], ['ἰδέα', 'εἰδέα'], ['κακοπάθεια', 'κακοπαθία'],
  ['πανοικί', 'πανοικεί'], ['πορία', 'πορεία'], ['σάπφειρος', 'σάπφιρος'], ['ταμιεῖον', 'ταμεῖον'], ['φαρμακία', 'φαρμακεία'],
  ['χαλκεῖον', 'χαλκίον'], ['ἀπορρίπτω', 'ἀπορίπτω'], ['ἐπιρρίπτω', 'ἐπιρίπτω'], ['γιώρας', 'γειώρας'], ['ἐκλογιστεία', 'ἐκλογιστία'],
  ['ἑστιατορεία', 'ἑστιατορία'], ['λιχήν', 'λειχήν'], ['ναζειραῖος', 'ναζιραῖος'], ['ὀρφανεία', 'ὀρφανία'], ['παρδάλιος', 'παρδάλειος'],
  ['πολυανδρεῖον', 'πολυάνδριον'], ['φυγαδεῖον', 'φυγάδιον'], ['Ἰωάνης', 'Ἰωάννης'], ['Σαδδώκ', 'Σαδώκ'], ['Ἰεροσολυμείτης', 'Ἱεροσολυμίτης'],
  // One name with two Greek spellings, each read in its verses (`Σαδούχ` is Zadok the priest in 3 Kingdoms 4:4).
  ['Σαδούχ', 'Σαδώκ'], ['Σαδδούκ', 'Σαδώκ'], ['Βαιθλέεμ', 'Βηθλέεμ'], ['Βεθλέεμ', 'Βηθλέεμ'], ['Φάλεχ', 'Φάλεκ'],
  ['Ἰάρεδ', 'Ἰάρετ'], ['Μαθθουσάλα', 'Μαθουσαλά'], ['Νασσών', 'Ναασσών'], ['Ἀσάβ', 'Ἀσάφ'], ['Ἀχάς', 'Ἀχάζ'],
  ['Κόρεε', 'Κόρε'], ['Ἐλεισάβεθ', 'Ἐλισάβετ'], ['Ἰωσαφάθ', 'Ἰωσαφάτ'], ['Ὡσή', 'Ὡσηέ'], ['Ῥααμά', 'Ῥαμά'],
  ['Γούγ', 'Γώγ'],
  // Spellings of one name within the LXX (docs/review/lxx-name-variants.tsv).
  ['Σενναάρ', 'Σεναάρ'], ['Ναβδεήλ', 'Ναβδαιήλ'], ['Ἰετούρ', 'Ἰεττούρ'], ['Μεραρεί', 'Μερραρεί'], ['Γεδσών', 'Γεεδσών'],
  ['Μοολεί', 'Μοολλεί'], ['Φαδασούρ', 'Φαδασσούρ'], ['Φαγαιήλ', 'Φαγεήλ'], ['Γαδεωνεί', 'Γαδαιωνεί'], ['Μουσεί', 'Μοουσεί'],
  ['Ἰάσσα', 'Ἰάσα'], ['Μαγεδδώ', 'Μαγεδώ'], ['Βαιθσάν', 'Βαιθσαάν'], ['Ἀβεννήρ', 'Ἀβενήρ'], ['Ἰεβόσθε', 'Ἰεβόσθαι'],
  ['Ἁδραάζαρ', 'Ἁδράζαρ'], ['Ῥαββάθ', 'Ῥαβάθ'], ['Ἀχειμάας', 'Ἀχειμάς'], ['Ῥαασσών', 'Ῥασσών'], ['Ὄολλα', 'Ὄολα'], ['Ὀόλιβα', 'Ὄλιβα'],
  // docs/review/lxx-name-variants-2.tsv.
  ['Μωσῆς', 'Μωυσῆς'], ['Σαλομών', 'Σαλωμών'], ['Ἰωνάθας', 'Ἰωναθάν'], ['Μανασσῆ', 'Μανασσῆς'], ['Γαλαάθ', 'Γαλαάδ'], ['Γαλαάμ', 'Γαλαάδ'],
  ['Ἰεροβεάμ', 'Ἰεροβοάμ'], ['Σαφφάν', 'Σαφάν'], ['Βαιτυλουά', 'Βαιτουλουά'], ['Γαβαήλος', 'Γαβαήλ'],
].map(pair => pair.map(lemma => lemma.normalize('NFC')) as [string, string]));

/** Homonyms that the source numbers itself, and their Strong's numbers. */
const HOMONYMS: Readonly<Record<string, string>> = { 'lxx:verb|ἄπειμι (i)': 'G548', 'lxx:verb|ἄπειμι (ii)': 'G549' };

/**
 * Of a word with several Strong's numbers, the one that means the plain word (`ἅγιος` G40, beside
 * `τὰ ἅγια` G39). It takes the entries without a number that nothing else places; reviewed by hand.
 */
const PRINCIPAL = new Set(`G40 G159 G301 G680 G942 G1487 G2068 G2424 G2570 G3173 G3403 G3757 G3778 G3956 G3962 G4012 G4113 G4150 G4190
  G4308 G4387 G4413 G5036 G5306 G5333`.split(/\s+/u));

/** MACULA writes some of the indefinite `τις` with the accent of the question word, and one `οὔ` like the relative. */
const RESPELLED: Readonly<Record<string, string>> = { 'nt:G5100:pronoun|τίσ': 'τις', 'nt:G3756:adverb|οὗ': 'οὐ' };

/** A headword as printed: `Ἁδασάν (II)`, `γηράσκω/γηράω` and `ια᾽` lose the source's own marks. */
export const printed = (lemma: string) =>
  lemma.normalize('NFC').replace(/ \([IV]+\)$/u, '').replace(/\/.*$/u, '').replace(/᾽$/u, '').replace(/o/gu, 'ο').trim();

/**
 * The spelling that variants of a word share. Accent, iota subscript and diaeresis never count.
 * A breathing counts in names only (`Ἀδά`, `Ἅδα`), and ει is ι in names only (`Σειών`, `Σιών`).
 * A capital counts (`γάζα`, `Γάζα`) except in the words listed in SAME.
 */
export function headwordKey(lemma: string): string {
  // A letter numeral (`η᾽`, 8) is not the word that its letter would spell (`ἤ`).
  if (/^\p{Script=Greek}{1,3}᾽$/u.test(lemma)) return '#' + lemma.normalize('NFC');
  const nfc = printed(lemma).replace(/\([νς]\)$/u, '');
  const word = SAME.get(nfc) ?? nfc;
  if (DIFFERENT.has(word)) return '=' + word;
  const name = /^\p{Lu}/u.test(word);
  const bare = word.normalize('NFD').replace(name ? /[\u0300\u0301\u0342\u0345\u0308]/gu : /\p{M}/gu, '');
  return (name ? bare.replace(/ει/gu, 'ι').replace(/^Ει/u, 'Ι') : bare).normalize('NFC');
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
/** Whether a gloss already stands in another as a whole word (`as` in `as/just as`), however short it is. */
const contains = (known: string, gloss: string) =>
  ` ${known.toLowerCase().replace(/[^a-z]+/gu, ' ')} `.includes(` ${gloss.toLowerCase().replace(/[^a-z]+/gu, ' ').trim()} `);

/**
 * The one definition of a row: up to three glosses, each entry's own before the further ones of
 * its LXX uses (`then; but` for `δέ`), leaving out one that repeats a word of an earlier one, and the bare
 * transliteration of a name that already has a gloss (`Sadouch` after `Zadok`).
 */
function joinGlosses(parts: readonly GreekLexiconEntry[]): string {
  const glosses: string[] = [];
  const candidates = [
    ...parts.map(part => [part.gloss, part.lemma, isName(part)] as const),
    // A name's further glosses are only other spellings of it.
    ...parts.filter(part => !isName(part)).flatMap(part => part.lxx.flatMap(([, lemma, , found]) =>
      found.map(gloss => [gloss, lemma, false] as const))),
  ];
  for (const [gloss, lemma, name] of candidates) {
    if (!gloss || glosses.some(known => contains(known, gloss) || agree(known, gloss))) continue;
    if (glosses.length && name && gloss === transliterateGreekProperNoun(printed(lemma))) continue;
    glosses.push(gloss);
  }
  return glosses.slice(0, 3).join('; ');
}

/**
 * Split the spellings of one word by Strong's number: two numbers are always two rows. An entry
 * without a number joins the only row there is, else the only one that shares its part of speech
 * or gloss, else the principal number's row; failing all, it stays a row of its own.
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
      ?? only(known => entryStrongs(known).length > 0 && agree(known.gloss, part.gloss))
      ?? only(known => entryStrongs(known).some(number => PRINCIPAL.has(number)));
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
    const strongs = [...new Set(parts.flatMap(entryStrongs))];
    const senses = nt.length && lxx.length ? SENSES.get(`${strongs.join()} ${printed(first.lemma)}`) : undefined;
    return {
      id: first.id, members: parts.map(part => part.id), lemma: printed(first.lemma), nt, lxx,
      kind: nt.length ? lxx.length ? 'shared' : 'nt' : 'lxx',
      gloss: joinGlosses(parts) || (name ? transliterateGreekProperNoun(printed(first.lemma)) : ''),
      name,
      ...(senses && { senses }),
      strongs,
      headwords: [...new Set(parts.flatMap(part => part.headwords))],
    };
  });
}

const grouped = new WeakMap<readonly GreekLexiconEntry[], GreekHeadword[]>();

/** The rows of the whole dictionary, grouped once for each load of the lexicon. */
export async function loadGreekHeadwords(): Promise<GreekHeadword[]> {
  const entries = await loadGreekLexicon();
  const rows = grouped.get(entries) ?? groupHeadwords(entries);
  grouped.set(entries, rows);
  return rows;
}
