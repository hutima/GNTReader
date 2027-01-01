/**
 * Root families of Greek words. New Testament words follow the derivations of Strong's dictionary;
 * the other words of the LXX are taken apart by rule (prefix, stem, ending) and joined to the
 * words whose stem they share. Corrections by hand: `greek-roots-review.json`.
 */
import type { GreekHeadword } from '../../src/io/greekHeadwords';

export interface Derivation { dt?: string; r?: string }
export interface RootReview {
  /** Words that are not from the word Strong's or the rule names: each starts a root of its own. */
  cut: string[];
  /** The word or words that a word does come from, where the rules miss it. */
  from: Record<string, string[]>;
  /** Words to keep out of a root: `lemma` → roots. */
  drop: Record<string, string[]>;
  /** Words to put under a root that the rule does not find. */
  add: Record<string, string[]>;
}

/** Prepositions, particles, pronouns and other parts that say nothing about a word's meaning. */
const SMALL = new Set(`ἀνά ἀντί ἀπό διά εἰς ἐκ ἐν ἐπί κατά μετά παρά περί πρό πρός σύν ὑπέρ ὑπό ἅμα ἄνευ ὁ ὅς ὅδε οὗτος ἐκεῖνος αὐτός ἐγώ σύ τις τίς τὶς
  ὅστις οὐ μή καί δέ τέ τε γέ γε γάρ ἄν ἐάν εἰ ὅτι ὅτε ὡς ἀλλά ἄρα ἆρα ἤ μέν νή δή πού ποῦ πότε ποτέ πω πώς πῶς ἑαυτοῦ ἐμοῦ ἐμός σός ἡμεῖς ὑμεῖς ἡμῶν ὑμῶν μου σου
  ἄνω κάτω ἔξω ἔσω ἐκτός ἐντός χωρίς α εἰμί ὤν ἐστί τοῦ ἵνα ὅπου ὅθεν ἔτι οὖν τοί πέρ δεῦρο εἶτα ναί μά ὥσπερ ὅσος οἷος ποῖος πόσος τοιοῦτος ἕως ἄχρι μέχρι πλήν πρίν Ἄλφα εὖ δίς τρίς`
  .split(/\s+/u).map((w) => w.normalize('NFC')));

export const plain = (lemma: string) => lemma.normalize('NFD').toLowerCase().replace(/\([^)]*\)/gu, '')
  .replace(/[\u0300\u0301\u0342\u0345\u0308]/gu, '').replace(/ς/gu, 'σ').normalize('NFC');
const bare = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '');

/** What a dictionary form ends in; the rest is its stem. */
const INFLECTION = /(?:εομαι|αομαι|οομαι|ευομαι|ομαι|υμι|ημι|ωμι|αμαι|εμαι|εω|αω|οω|ω|οσ|ον|οι|αι|ησ|ασ|εσ|ισ|υσ|η|α|ουσ|ουν|ων|ωσ)$/u;
const VERB = 'ω|εω|αω|οω|αζω|ιζω|υζω|υνω|αινω|ανω|ευω|ομαι|εομαι|αομαι|οομαι|ευομαι|αζομαι|ιζομαι|αινομαι|υνομαι|ημι|υμι|ωμι|υμαι|εσκω|ισκω|σσω|ττω';
const NOUN = 'οσ|ον|η|α|ια|εια|οια|ησ|ασ|ισ|υσ|ων|ωρ|ηρ|ωσ|ουσ|ουν|μα|μοσ|μη|μων|μονη|σισ|σια|σμα|σμοσ|σμη|τησ|τησ|τηρ|τωρ|τισ|τρια|τρισ|τροσ|τρον|τοσ|τη|τεοσ|τικοσ|ικοσ|ικη|ικον|ιοσ|ιον|ειοσ|ειον|αιοσ|ινοσ|εινοσ|ανοσ|ιμοσ|σιμοσ|ωδησ|ηροσ|εροσ|αλεοσ|ηλοσ|ωλοσ|οτησ|υτησ|ιτησ|ιτισ|συνη|οσυνη|ωσυνη|ευσ|τηριον|τηριοσ|ισκοσ|ισκη|ιδιον|αριον|υλλιον|εοσ|ουσ|εωσ|ικωσ|ιμωσ|ηδον|αδην|δην|θεν|ακισ|ι|τι|στι|ιστι|αξ|ιξ|αδα|ασ|εων|ωνη|ινη|νοσ|νη|λοσ|λη|ροσ|ρα|ρον';
const ENDING = new RegExp(`^(?:${VERB}|(?:[αεηιουω]|ευ|ισ|ασ|αν|υν|οσ|ησ|ωσ|εσ)?(?:${NOUN}))$`, 'u');

const PREFIXES = ['αντι', 'αντ', 'ανθ', 'ανα', 'αν', 'απο', 'απ', 'αφ', 'δια', 'δι', 'εισ', 'εκ', 'εξ', 'εν', 'εμ', 'εγ', 'ελ', 'ερ', 'επι', 'επ', 'εφ', 'κατα',
  'κατ', 'καθ', 'μετα', 'μετ', 'μεθ', 'παρα', 'παρ', 'περι', 'προσ', 'προ', 'συν', 'συμ', 'συγ', 'συλ', 'συσ', 'συρ', 'συ', 'υπερ', 'υπο', 'υπ', 'υφ', 'ευ', 'δυσ', 'α'];

/** The word, and what is left of it after one to three prefixes. */
function inners(word: string): { rest: string; prefixed: boolean }[] {
  const found = new Map<string, boolean>([[word, false]]);
  let layer = [bare(word)];
  for (let depth = 0; depth < 3; depth++) {
    layer = layer.flatMap((w) => PREFIXES.filter((p) => w.startsWith(p) && w.length - p.length >= 4).flatMap((p) => {
      const rest = w.slice(p.length);
      return /^ρρ/u.test(rest) ? [rest.slice(1)] : [rest];
    }));
    for (const rest of layer) if (!found.has(rest)) found.set(rest, true);
  }
  return [...found].map(([rest, prefixed]) => ({ rest, prefixed }));
}

/** Consonants, with aspirates and doubled letters made plain (τρέφω, θρέμμα). */
const skeleton = (word: string) => bare(word).replace(/[αεηιουω]/gu, '').replace(/θ/gu, 'τ').replace(/φ/gu, 'π').replace(/χ/gu, 'κ')
  .replace(/πτ/gu, 'π').replace(/(.)\1+/gu, '$1');
/** Whether the spelling bears out a derivation in Strong's, which often guesses (ἄγγελος from ἄγω). */
export function plausible(child: string, parent: string): boolean {
  const [c, p] = [bare(plain(child)), bare(plain(parent))];
  const stem = p.replace(INFLECTION, '');
  if (c.endsWith(p) || p.startsWith(c.replace(INFLECTION, '')) && c.length > 4) return true;
  if (stem.length >= 2 && inners(plain(child)).some(({ rest }) => bare(rest).startsWith(stem) && ENDING.test(bare(rest).slice(stem.length)))) return true;
  const bones = skeleton(stem);
  // The end of a verb's stem changes before an ending: φυλάσσω, φύλαξ; βαπτίζω, βάπτισμα; γράφω, γράμμα.
  const firm = /σκ$/u.test(bones) ? bones.slice(0, -2) : bones.slice(0, -1);
  return bones.length >= 2 && skeleton(c).includes(bones) || firm.length >= 2 && /ω$|μαι$/u.test(p) && skeleton(c).includes(firm);
}

export interface Placed { roots: Set<string>; how: 'strong' | 'stem' | 'compound' | 'self' | 'review'; via?: string }

export function greekRoots(rows: readonly GreekHeadword[], derivations: Readonly<Record<string, Derivation>>, review: RootReview) {
  const words = rows.filter((row) => !row.name);
  const cut = new Set(review.cut.map((lemma) => lemma.normalize('NFC')));
  const uses = (row: GreekHeadword) => row.nt.reduce((sum, [n]) => sum + n, 0)
    + row.lxx.reduce((sum, [, , , , works]) => sum + Object.values(works).reduce((n, [count]) => n + count, 0), 0);
  const byStrong = new Map<string, GreekHeadword>();
  for (const row of rows) for (const strong of row.strongs) if (!byStrong.has(strong.slice(1))) byStrong.set(strong.slice(1), row);
  const from = new Map(Object.entries(review.from).map(([lemma, parents]) => [lemma.normalize('NFC'), parents.map((w) => w.normalize('NFC'))]));
  const placed = new Map<GreekHeadword, Placed>();

  // Strong's: every "from" leads back to the words at the start; a comparison or a guess does not count.
  const parentsOf = (strong: string): string[] => {
    const text = (derivations[strong]?.dt ?? '').replace(/\((?![^)]*\bG\d)[^)]*\)/gu, '').split(/;|\bcompare\b|\bperhaps\b|\bprobably\b|\bpresumed\b|\bapparently\b|\bakin to\b|\bthrough the idea\b|\bby implication\b/u)[0]!;
    return [...text.matchAll(/G(\d+)/gu)].map((m) => m[1]!).filter((n) => n !== strong);
  };
  const lemmaOf = (strong: string) => byStrong.get(strong)?.lemma.normalize('NFC')
    ?? [...Object.values(derivations)].map((d) => new RegExp(`G${strong} \\(([^)]*)\\)`, 'u').exec(d.dt ?? '')?.[1]).find(Boolean)?.normalize('NFC');
  const memo = new Map<string, Set<string>>();
  const rootsOf = (strong: string, seen: readonly string[] = []): Set<string> => {
    const known = memo.get(strong);
    if (known) return known;
    if (seen.includes(strong)) return new Set();
    const lemma = lemmaOf(strong);
    if (lemma && SMALL.has(lemma)) return new Set();
    const given = lemma ? from.get(lemma) : undefined;
    const up = given ? new Set(given.flatMap((word) => {
      const row = words.find((w) => w.strongs.length && w.lemma.normalize('NFC') === word);
      return row ? [...rootsOf(row.strongs[0]!.slice(1), [...seen, strong])] : [word];
    })) : new Set((lemma && cut.has(lemma) ? [] : parentsOf(strong)).filter((n) => { const parent = lemmaOf(n); return !parent || !lemma || SMALL.has(parent) || plausible(lemma, parent); }).flatMap((n) => [...rootsOf(n, [...seen, strong])]));
    const roots = up.size ? up : new Set(lemma ? [lemma] : []);
    if (!seen.length) memo.set(strong, roots);
    return roots;
  };
  for (const row of words) {
    if (!row.strongs.length || SMALL.has(row.lemma.normalize('NFC'))) continue;
    const roots = new Set(row.strongs.flatMap((strong) => [...rootsOf(strong.slice(1))]));
    if (roots.size) placed.set(row, { roots, how: 'strong' });
  }

  // Stems of the words placed so far; an ambiguous stem keeps all its words.
  type Base = { row: GreekHeadword; stem: string; word: string };
  const bases = new Map<string, Base[]>();
  const learn = (row: GreekHeadword) => {
    const word = plain(row.lemma);
    const stem = bare(word).replace(INFLECTION, '');
    if (stem.length < 3) return;
    const list = bases.get(stem) ?? [];
    list.push({ row, stem, word });
    bases.set(stem, list);
  };
  for (const row of placed.keys()) learn(row);

  const size = (row: GreekHeadword) => placed.get(row)!.roots.size;
  /** Of words with the same stem: the simplest, then the commonest. */
  const best = (list: Base[]) => [...list].sort((a, b) => size(a.row) - size(b.row) || uses(b.row) - uses(a.row))[0]!;
  const rough = (word: string) => word.normalize('NFD').includes('\u0314');
  const SHORT_TAILS = new Set(['αρχ', 'εργ', 'ουργ', 'αγρ']);
  const stemMatch = (rest: string, prefixed: boolean): Base | undefined => {
    const w = bare(rest);
    for (let end = w.length - 1; end >= 3; end--) {
      const found = bases.get(w.slice(0, end));
      if (!found || !ENDING.test(w.slice(end))) continue;
      const fit = found.filter((base) => prefixed || !/^[αεηιουω]/u.test(w) || rough(base.word) === rough(rest));
      if (fit.length) return best(fit);
    }
    return undefined;
  };
  const compound = (rest: string): [Base, Base] | undefined => {
    const w = bare(rest);
    for (let cut = w.length - 4; cut >= 3; cut--) {
      const start = w.slice(0, cut);
      const heads = (bases.get(start) ?? bases.get(start.replace(/[οιηαευ]$/u, '')) ?? [])
        .filter((base) => !/^[αεηιουω]/u.test(w) || rough(base.word) === rough(rest));
      const spelled = heads.filter((base) => bare(base.word).startsWith(start));
      const tail = heads.length ? stemMatch(w.slice(cut), true) : undefined;
      if (tail && (tail.stem.length > 3 || !/^[αεηιουω]/u.test(tail.stem) || SHORT_TAILS.has(tail.stem))) {
        return [best(spelled.length ? spelled : heads), tail];
      }
    }
    return undefined;
  };

  // Short words first, so that a compound finds its parts.
  const rest = words.filter((row) => !placed.has(row) && !SMALL.has(row.lemma.normalize('NFC')) && !/^\p{Script=Greek}᾽/u.test(row.lemma))
    .sort((a, b) => plain(a.lemma).length - plain(b.lemma).length || a.lemma.localeCompare(b.lemma, 'el'));
  for (const row of rest) {
    const given = from.get(row.lemma.normalize('NFC'));
    if (given) {
      const parents = given.map((word) => [...placed].find(([w]) => w.lemma.normalize('NFC') === word)?.[1].roots ?? [word]);
      placed.set(row, { roots: new Set(parents.flatMap((roots) => [...roots])), how: 'review' });
      learn(row);
      continue;
    }
    if (cut.has(row.lemma.normalize('NFC'))) {
      placed.set(row, { roots: new Set([row.lemma.normalize('NFC')]), how: 'self' });
      learn(row);
      continue;
    }
    const options = inners(plain(row.lemma));
    let match: Base | undefined;
    for (const { rest: inner, prefixed } of options) {
      const found = stemMatch(inner, prefixed);
      if (found && (!match || found.stem.length > match.stem.length)) match = found;
    }
    const pair = match ? undefined : options.map(({ rest: inner }) => compound(inner)).find(Boolean);
    if (pair) {
      placed.set(row, { roots: new Set(pair.flatMap((base) => [...placed.get(base.row)!.roots])), how: 'compound', via: pair.map((b) => b.row.lemma).join('+') });
    } else if (match) placed.set(row, { roots: new Set(placed.get(match.row)!.roots), how: 'stem', via: match.row.lemma });
    else placed.set(row, { roots: new Set([row.lemma.normalize('NFC')]), how: 'self' });
    learn(row);
  }

  for (const row of words) {
    const lemma = row.lemma.normalize('NFC');
    const entry = placed.get(row);
    for (const root of review.drop[lemma] ?? []) entry?.roots.delete(root);
    for (const root of review.add[lemma] ?? []) entry?.roots.add(root);
  }
  return placed;
}
