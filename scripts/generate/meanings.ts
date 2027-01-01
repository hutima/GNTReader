/**
 * Which words of one root are close in meaning, by the words that their English definitions share.
 * A shared word counts for more the rarer it is, and near synonyms count as one.
 */
const EMPTY = new Set(`a an and or the of to in on at by for from with as is are was were be been being am i he she it they we you who whom whose which that this these those
  one ones thing things something anything someone any some all not no non un so such same other another own very more most much many etc eg ie especially properly literally figuratively
  specially generally usually sometimes often implication by analogy extension through into out up down off over under about upon against between unto than then when where how what
  do does did done make makes made making have has had having get give given giving take taken put set cause causative causatively become becoming can may might will shall should would must
  state act action person persons man men people place used use form sense person character general intransitively transitively pass mid act perh prob also only but if esp lit fig opp compare
  kind part certain particular case way manner quality condition fact object subject adv adj noun verb aramaic hebrew greek corresponding abstract concrete abstractly concretely collectively wide
  application variety applications fully full utterly idiom self selves himself itself oneself thee thou thy his her their its my our your me him them us`.split(/\s+/u));

/** Words that stand for one idea; the first names it. */
const SAME = new Map(`speak say said saying speech spoke spoken tell told word utter utterance talk
good well better best goodness goodly
know knew known knowledge
think thought mind
see saw seen sight behold look vision
live life alive living lively
die death dead dying deadly mortal slay kill slain
go went gone
run ran
bear bore borne carry bring brought
send sent
sit sat seat
stand stood
fall fell fallen
write wrote written writing scribe
choose chose chosen choice
teach taught teacher doctrine instruct instruction
believe belief faith faithful trust
righteous righteousness just justly justice justify justification upright
glory glorify glorified glorious gloriously
praise praiseworthy
assembly assemble congregation
rule ruler reign king kingdom royal queen govern governor chief
strong strength mighty might power powerful force
holy holiness sacred consecrate sanctify hallow
heal health healing cure
build built builder
beget birth born begotten generation offspring
love beloved loving affection
bind bound bond
break broke broken
wise wisdom prudent prudence
judge judgment judgement
hide hid hidden secret conceal
high height lofty exalt
deep depth
long length
wide width broad breadth
strive strife
give gift
sell sold
buy bought
lead led leader guide
drink drank drunk
eat ate eaten food
build building
hear heard hearing
poor poverty
rich wealth riches
proud pride
true truth truly
evil bad wicked wickedness ill
new renew anew
free freedom liberty release loose
angry anger wrath
glad joy rejoice gladness
count number reckon
sin sinful sinner sinned
fear afraid
old age aged
save salvation saved savior saviour deliver deliverance rescue
serve servant service serving servitude
sacrifice sacrificial
prophet prophecy prophesy prophetess
dwell dwelling abode inhabitant tabernacle
child children`.split('\n').flatMap((line) => { const words = line.split(' '); return words.map((word): [string, string] => [word, words[0]!]); }));

const stem = (word: string) => {
  if (SAME.has(word)) return SAME.get(word)!;
  const cut = word.replace(/(?:fulness|iness|ousness|ness|ingly|edly|ments?|ations?|itions?|ions?|ings?|ers?|ors?|ful|less|ies|ied|ily|ity|ly|ed|es|s|ance|ence|able|ible|al|ous|y|e)$/u, '');
  const short = cut.length >= 3 ? cut.replace(/([b-df-hj-km-np-rtv-z])\1$/u, '$1') : word;
  return SAME.get(short) ?? SAME.get(`${short}e`) ?? short;
};

export const ideas = (text: string) => new Set((text.toLowerCase().replace(/[’']s?\b/gu, '').match(/[a-z]+/gu) ?? [])
  .filter((word) => word.length > 1 && !EMPTY.has(word)).map(stem));

export interface Meaning { /** The gloss the app shows. */ gloss: string; /** Longer definitions. */ more: string }

/** From this closeness on, two words count as close. Strict: a word left out is still in the list, unticked. */
export const CLOSE = 0.55;

/** For each word, which later words are close to it. */
export function closePairs(words: readonly string[], meaningOf: (word: string) => Meaning, near: (a: Meaning, b: Meaning) => number): number[][] {
  return words.map((a, i) => words.flatMap((b, j) => j > i && near(meaningOf(a), meaningOf(b)) >= CLOSE ? [j] : []));
}

/** Tests pairs of words against how common each idea is in the whole dictionary. */
export function closeness(all: readonly Meaning[]) {
  const seen = new Map<string, number>();
  const sets = new Map<Meaning, { main: Set<string>; all: Set<string> }>();
  for (const meaning of all) {
    const main = ideas(meaning.gloss);
    const both = new Set([...main, ...ideas(meaning.more)]);
    sets.set(meaning, { main, all: both });
    for (const idea of both) seen.set(idea, (seen.get(idea) ?? 0) + 1);
  }
  const weight = (idea: string) => Math.log(all.length / (seen.get(idea) ?? 1));
  const sum = (set: Iterable<string>) => [...set].reduce((total, idea) => total + weight(idea), 0);
  /** The share of a word's gloss that the other word's definition also has, the better of both ways. */
  return (a: Meaning, b: Meaning) => {
    const [x, y] = [sets.get(a)!, sets.get(b)!];
    const part = (main: Set<string>, other: Set<string>) => main.size ? sum([...main].filter((idea) => other.has(idea))) / sum(main) : 0;
    const shared = sum([...x.all].filter((idea) => y.all.has(idea)));
    const whole = shared / (Math.sqrt(sum(x.all) * sum(y.all)) || 1);
    return Math.max((part(x.main, y.all) + part(y.main, x.all)) / 2, whole);
  };
}

/** How alike two words are in the English that translates them, verse by verse (cosine of the counts). */
export function translatedAlike(a: ReadonlyMap<string, number> | undefined, b: ReadonlyMap<string, number> | undefined): number {
  if (!a?.size || !b?.size) return 0;
  const length = (counts: ReadonlyMap<string, number>) => Math.sqrt([...counts.values()].reduce((sum, n) => sum + n * n, 0));
  return [...a].reduce((sum, [idea, n]) => sum + n * (b.get(idea) ?? 0), 0) / (length(a) * length(b));
}
