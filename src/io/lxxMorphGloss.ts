import type { ReadingToken } from '@/domain/schema';
import { accentedGreekLemma } from './greekLexicalKey';
import {
  pastParticiple, pastTense, pluralNoun, presentParticiple, thirdPerson,
} from './englishInflection';
import { inlineLxxGlossForToken, inlineLxxProvisionalGlossForToken } from './lxxGlosses';

/**
 * Rough, mechanical glosses for the LXX: the dictionary gloss adjusted to the
 * word's parsing ("to say" + aorist 3rd singular -> "he said"). Rules only, no
 * per-word data. A word whose parsing is missing keeps its dictionary gloss.
 */

type Case = 'nom' | 'gen' | 'dat' | 'acc' | 'voc';
interface Nominal { cases: Set<Case>; genders: Set<string>; plural: boolean | undefined }
interface Word {
  token: ReadingToken;
  base: string;
  lemma: string;
  pos: string;
  parsing: string;
  /** Surface without accents, for the few forms the parsing does not separate. */
  plain: string;
  nominal: Nominal | undefined;
  clause: string | undefined;
  role: string | undefined;
}

const plainGreek = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/gu, 'σ');
const lemmaSet = (words: string) => new Set(words.split(' ').map(accentedGreekLemma));

/** Dictionary glosses that do not inflect well ("Gentiles" for a singular, "no" for οὐ). */
const BASE_OVERRIDES = new Map(Object.entries({
  'noun|ἔθνος': 'nation', 'particle|οὐ': 'not', 'particle|οὐχί': 'not', 'verb|γίνομαι': 'to become', 'verb|θέλω': 'to want',
  // The dictionary gives the New Testament sense; these are the usual senses in the LXX.
  'verb|πίπτω': 'to fall', 'verb|παρακαλέω': 'to comfort', 'verb|καθίζω': 'to sit', 'verb|εὐφραίνω': 'to rejoice', 'verb|ἀναστρέφω': 'to return',
  'verb|ἐξομολογέομαι': 'to give thanks', 'verb|θλίβω': 'to afflict', 'verb|βούλομαι': 'to wish', 'verb|καταδιώκω': 'to pursue',
  'verb|ἐξιλάσκομαι': 'to atone', 'verb|λατρεύω': 'to serve', 'verb|δουλεύω': 'to serve', 'verb|ἡγέομαι': 'to lead', 'verb|διατίθημι': 'to make',
  'verb|ἐγκαταλείπω': 'to forsake', 'verb|τελευτάω': 'to die', 'verb|εὐοδόω': 'to prosper', 'verb|ὑπάρχω': 'to be', 'verb|καίω': 'to burn',
  'verb|ἐκκαίω': 'to kindle', 'verb|ἐξουδενόω': 'to despise', 'verb|προκαταλαμβάνω': 'to capture', 'verb|ἀγχιστεύω': 'to act as kin',
  'verb|διαχωρίζω': 'to separate', 'verb|ἐπιφέρω': 'to bring upon', 'verb|προσοχθίζω': 'to loathe', 'verb|δεσπόζω': 'to rule', 'verb|δυναστεύω': 'to rule',
  'verb|λανθάνω': 'to escape notice', 'verb|καταστρώννυμι': 'to lay low', 'verb|ἀτεκνόω': 'to bereave', 'verb|ἐκστρέφω': 'to pervert',
  'verb|τολμάω': 'to dare', 'verb|ἄρχω': 'to rule',
  'noun|παρεμβολή': 'camp', 'noun|θλῖψις': 'affliction', 'noun|συναγωγή': 'congregation', 'noun|σωτήριον': 'salvation', 'noun|αὐλή': 'court',
  'noun|τέλος': 'end', 'noun|ὅριον': 'border', 'noun|πληγή': 'wound', 'noun|πηγή': 'spring', 'noun|ὁδός': 'way', 'noun|ῥῆμα': 'word',
  'noun|εὐλογία': 'blessing', 'noun|ὅρασις': 'vision', 'noun|ᾅδης': 'Hades', 'noun|λιμός': 'famine', 'noun|πνοή': 'breath',
  'noun|στερέωμα': 'firmament', 'noun|ὁλοκαύτωσις': 'burnt offering',
}).map(([key, gloss]) => [accentedGreekLemma(key), gloss]));

/** Verbs whose sense depends on the form: middle ἄρχομαι "begin", ἀπόλλυμαι "perish", κόπτομαι "mourn"; perfect πέποιθα "trust". */
const BASE_BY_FORM = ([['ἄρχω', /\bmid\b/u, 'to begin'], ['ἀπόλλυμι', /\bmid\b/u, 'to perish'], ['κόπτω', /\bmid\b/u, 'to mourn'],
  ['πείθω', /\bp(?:luper|er)f\b.*\bact\b/u, 'to trust']] as const).map(([word, form, gloss]) => ({ lemma: accentedGreekLemma(word), form, gloss }));

/** Datives that name a person: "to the king". Other bare datives read "in". */
const PEOPLE = lemmaSet('κύριος θεός υἱός βασιλεύς λαός ἀνήρ ἄνθρωπος πατήρ γυνή ἀδελφός ἱερεύς ἄρχων θυγάτηρ παῖς ἐχθρός προφήτης μήτηρ ἄγγελος τέκνον δοῦλος ἔθνος φυλή σπέρμα οἶκος πρεσβύτερος παιδίον παιδάριον ἀδελφή δίκαιος ἀσεβής πτωχός γενεά συναγωγή');
/** Datives of means: "with the sword". */
const INSTRUMENTS = lemmaSet('σάλπιγξ χεῖλος ῥομφαία μάχαιρα λίθος πῦρ φωνή ῥάβδος ἔλαιον πούς χείρ τόξον δόρυ ξύλον ὕδωρ αἷμα στόμα χαρά');
const DAYS = lemmaSet('ἡμέρα σάββατον νεομηνία');
/** Nouns that a bare undeclined name depends on: "sons of Israel". */
const TAKES_NAME = lemmaSet('υἱός θυγάτηρ οἶκος γῆ φυλή θεός ὄρος ἔρημος πύλη λαός πόλις κοιλάς γυνή παρεμβολή');

/** Active in sense whatever the voice of the form. */
const NEVER_PASSIVE = lemmaSet('κοιμάω εὐφραίνω ἵστημι ἀνίστημι ἀφίστημι ἐφίστημι παρίστημι ἀνθίστημι ἐξίστημι στρέφω ἐπιστρέφω ἀποστρέφω ἀναστρέφω μιμνήσκω φοβέω πορεύω παύω ἀναπαύω φαίνω ἀγαλλιάω πλανάω πείθω προσκολλάω ἀπόλλυμι κρατέω ἐπικαλέω σήπω');
/** Deponents whose -θη- forms are true passives: ἰάθημεν "we were healed". */
const DEPONENT_WITH_PASSIVE = lemmaSet('ἰάομαι λογίζομαι λυτρόομαι ῥύομαι ἐργάζομαι χαρίζομαι δέχομαι καταράομαι');
/** First aorist and future active of these are transitive. */
const TRANSITIVE_STEM = new Map([['ἵστημι', 'set up'], ['ἀνίστημι', 'raise up']].map(([lemma, gloss]) => [accentedGreekLemma(lemma!), gloss!]));
/** ποιέω is "do" with these objects and "make" with other nouns. */
const DONE = lemmaSet('ἔλεος δικαιοσύνη κρίμα κρίσις πονηρός ἁμαρτία ἀνομία ἀδικία θέλημα ἐντολή νόμος ῥῆμα λόγος ἔργον δικαίωμα ἀγαθός κακός πρόσταγμα βδέλυγμα ἐκδίκησις ἀλήθεια δύναμις');
const NO_PASSIVE_IN_ENGLISH = new Set(['be', 'go', 'come', 'die', 'live', 'sleep', 'stand', 'arise', 'rise', 'reign', 'fall', 'dwell', 'weep', 'sit', 'flee', 'have', 'become', 'rejoice', 'swear', 'depart', 'encamp', 'sin', 'cease', 'perish', 'arrive', 'happen', 'appear']);
/** Verbs that English does not put in the progressive. */
const STATIVE = new Set(['be', 'have', 'know', 'love', 'hate', 'want', 'will', 'fear', 'believe', 'understand', 'become', 'hear', 'see']);
/** Perfect forms with present meaning. */
const PERFECT_AS_PRESENT = lemmaSet('οἶδα ἵστημι παρίστημι ἀνθίστημι πείθω');

const PREPOSITIONS: Readonly<Partial<Record<string, Partial<Record<Case, string>>>>> = Object.fromEntries(
  Object.entries({
    διά: { gen: 'through', acc: 'because of' },
    μετά: { gen: 'with', acc: 'after' },
    κατά: { gen: 'against', acc: 'according to' },
    παρά: { gen: 'from', dat: 'with', acc: 'beside' },
    ὑπό: { gen: 'by', acc: 'under' },
    ὑπέρ: { gen: 'for', acc: 'above' },
    περί: { gen: 'about', acc: 'around' },
  } as Record<string, Partial<Record<Case, string>>>).map(([lemma, senses]) => [accentedGreekLemma(lemma), senses]),
);

const POSTPOSITIVE = lemmaSet('δέ γάρ μέν οὖν δή τε γε ἄν');
const MODAL_CONJUNCTION = lemmaSet('ἐάν ὅταν ἄν ἵνα ὅπως ἕως πρίν μήποτε ἡνίκα');
const COORDINATOR = lemmaSet('καί ἤ');

function parseNominal(pos: string, parsing: string): Nominal | undefined {
  if (!/\b(?:nom|gen|dat|acc|voc)\b/u.test(parsing) || /\b(?:ind|subj|opt|imperat|inf)\b/u.test(parsing)) return undefined;
  const words = parsing.split(/[\s/]+/u);
  const cases = new Set(words.filter((w): w is Case => /^(?:nom|gen|dat|acc|voc)$/u.test(w)));
  const genders = new Set(words.filter((w) => /^(?:masc|fem|neut)$/u.test(w)));
  const singular = words.includes('sg');
  const plural = words.includes('pl');
  return pos === 'verb' ? undefined : { cases, genders, plural: singular === plural ? undefined : plural };
}

const only = (nominal: Nominal | undefined, wanted: Case) =>
  nominal?.cases.size === 1 && nominal.cases.has(wanted);

function agree(a: Nominal | undefined, b: Nominal | undefined): boolean {
  if (!a || !b) return false;
  if (![...a.cases].some((c) => b.cases.has(c))) return false;
  if (a.plural !== undefined && b.plural !== undefined && a.plural !== b.plural) return false;
  return !a.genders.size || !b.genders.size || [...a.genders].some((g) => b.genders.has(g));
}

function adjacent(a: Word | undefined, b: Word | undefined): boolean {
  return Boolean(a && b && b.token.wordIndex === a.token.wordIndex + 1);
}

// ---------------------------------------------------------------- verbs

type Person = 1 | 2 | 3;

function beForm(tense: 'pres' | 'past', person: Person, plural: boolean): string {
  if (tense === 'past') return person !== 2 && !plural ? 'was' : 'were';
  if (plural || person === 2) return 'are';
  return person === 1 ? 'am' : 'is';
}

function isPassive(word: Word, verb: string): boolean {
  if (DEPONENT_WITH_PASSIVE.has(word.lemma)) return /\b(?:aor|fut)\b/u.test(word.parsing) && word.plain.includes('θη');
  if (!/\bpass\b/u.test(word.parsing) || word.lemma.endsWith('μαι') || NEVER_PASSIVE.has(word.lemma)) return false;
  if (NO_PASSIVE_IN_ENGLISH.has(verb.split(' ', 1)[0]!)) return false;
  if (!word.parsing.includes('mid/pass')) return true;
  // "mid/pass" covers two different sets of endings in the aorist and future.
  if (/\baor\b/u.test(word.parsing)) return /θ|η(?:ν|σ|μεν|τε|σαν)?$/u.test(word.plain) && !/σατο$|σαντο$|ετο$|οντο$/u.test(word.plain);
  if (/\bfut\b/u.test(word.parsing)) return /ησ(?:ομαι|η|ει|εται|ομεθα|εσθε|ονται)$/u.test(word.plain) && word.plain.includes('θησ');
  return true;
}

function participleGloss(word: Word, verb: string, articleBefore: Word | undefined): string {
  const passive = isPassive(word, verb);
  const state = /\bperf\b/u.test(word.parsing);
  let gloss: string;
  if (passive) gloss = /\bpres\b/u.test(word.parsing) ? `being ${pastParticiple(verb)}` : pastParticiple(verb);
  else if (/\baor\b/u.test(word.parsing) && !articleBefore) gloss = `having ${pastParticiple(verb)}`;
  else if (state && !PERFECT_AS_PRESENT.has(word.lemma) && !articleBefore) gloss = `having ${pastParticiple(verb)}`;
  else gloss = presentParticiple(verb);
  if (!articleBefore) return gloss;
  if (word.nominal?.genders.size === 1 && word.nominal.genders.has('neut')) return `${word.nominal.plural ? 'things' : 'thing'} ${gloss}`;
  return `${word.nominal?.plural ? 'ones' : 'one'} ${gloss}`;
}

function finiteGloss(word: Word, verb: string, hasSubject: boolean, afterModal: boolean, negated: boolean): string {
  const p = word.parsing.split(' or ')[0]!;
  const match = /\b([123])(?:st|nd|rd) (sg|pl)\b/u.exec(p);
  if (!match) return `to ${verb}`;
  const person = Number(match[1]) as Person;
  const plural = match[2] === 'pl';
  const passive = isPassive(word, verb);
  const head = verb.split(' ', 1)[0]!;
  const be = head === 'be';
  const rest = be ? verb.slice(2) : '';
  const reported = passive && ['announce', 'report', 'write', 'say', 'tell'].includes(head);
  const impersonal = be || head === 'become' || head === 'happen';
  if (word.lemma === accentedGreekLemma('γίνομαι') && !hasSubject && /\baor ind\b/u.test(p) && person === 3 && !plural) return 'it happened';
  const pronoun = hasSubject || (person === 3 && impersonal)
    ? '' : reported && person === 3 && !plural ? 'it ' : person === 1 ? (plural ? 'we ' : 'I ') : person === 2 ? 'you ' : plural ? 'they ' : 'he ';
  const agreeing = (phrase: string) =>
    be ? beForm('pres', person, plural) + rest : person === 3 && !plural ? thirdPerson(phrase) : phrase;
  const have = person === 3 && !plural ? 'has' : 'have';

  if (/\bimperat\b/u.test(p)) {
    const command = passive ? `be ${pastParticiple(verb)}` : verb;
    if (person === 2) return command;
    return `let ${hasSubject ? '' : plural ? 'them ' : 'him '}${command}`;
  }
  if (/\bopt\b/u.test(p)) return `may ${pronoun}${passive ? `be ${pastParticiple(verb)}` : verb}`;
  // The present subjunctive often shares its form with the indicative, so only the aorist reads "may".
  if (/\bsubj\b/u.test(p) && !afterModal && (/\baor\b/u.test(p) || (person === 1 && plural))) {
    const plain = passive ? `be ${pastParticiple(verb)}` : verb;
    if (negated) return `${pronoun}shall ${plain}`;
    if (person === 1 && plural) return `let us ${plain}`;
    return `${pronoun}may ${plain}`;
  }
  if (/\bfut\b/u.test(p)) return `${pronoun}will ${passive ? `be ${pastParticiple(verb)}` : verb}`;
  const present = /\b(?:pres|subj)\b/u.test(p) || (/\bperf\b/u.test(p) && PERFECT_AS_PRESENT.has(word.lemma));
  if (present) return pronoun + (passive ? `${beForm('pres', person, plural)} ${pastParticiple(verb)}` : agreeing(verb));
  if (/\bperf\b/u.test(p)) return `${pronoun}${have} ${passive ? 'been ' : ''}${pastParticiple(verb)}`;
  if (/\bplup\b/u.test(p) && !PERFECT_AS_PRESENT.has(word.lemma)) return `${pronoun}had ${passive ? 'been ' : ''}${pastParticiple(verb)}`;
  const was = beForm('past', person, plural);
  if (be) return `${pronoun}${was}${rest}`;
  if (passive) return `${pronoun}${was} ${/\bimperf\b/u.test(p) ? 'being ' : ''}${pastParticiple(verb)}`;
  if (/(?:^|\s)imperf\b/u.test(p) && !STATIVE.has(head)) return `${pronoun}${was} ${presentParticiple(verb)}`;
  return pronoun + pastTense(verb);
}

// ---------------------------------------------------------------- pronouns

const PERSONAL: Record<string, [subject: string, object: string, pluralSubject: string, pluralObject: string]> = {
  ἐγώ: ['I', 'me', 'we', 'us'],
  σύ: ['you', 'you', 'you', 'you'],
};
const DEMONSTRATIVE: Record<string, [string, string]> = { οὗτος: ['this', 'these'], ὅδε: ['this', 'these'], ἐκεῖνος: ['that', 'those'] };

function pronounGloss(word: Word, articleBefore: Word | undefined): string | undefined {
  const { lemma, nominal, plain } = word;
  if (!nominal) return undefined;
  const subject = nominal.cases.has('nom') && !nominal.cases.has('acc');
  const plural = Boolean(nominal.plural);
  const neuter = nominal.genders.size === 1 && nominal.genders.has('neut');
  if (lemma === accentedGreekLemma('αὐτός')) {
    if (articleBefore) return 'same';
    if (plural) return subject ? 'they' : 'them';
    if (/^αυτ(?:η|ησ|ην)$/u.test(plain)) return subject ? 'she' : 'her';
    if (plain === 'αυτο') return 'it';
    return subject ? 'he' : 'him';
  }
  const personal = PERSONAL[lemma];
  if (personal) return (plain.startsWith('κα') ? 'and ' : '') + personal[(plural ? 2 : 0) + (subject || only(nominal, 'voc') ? 0 : 1)];
  const demonstrative = Object.entries(DEMONSTRATIVE).find(([key]) => accentedGreekLemma(key) === lemma)?.[1];
  if (demonstrative) return demonstrative[plural ? 1 : 0];
  if (lemma === accentedGreekLemma('ὅς')) return nominal.genders.size !== 1 || !nominal.genders.has('masc') ? 'which' : subject ? 'who' : 'whom';
  if (lemma === accentedGreekLemma('τίς')) return neuter ? 'what?' : subject ? 'who?' : 'whom?';
  if (lemma === accentedGreekLemma('τις')) return neuter ? 'something' : plural ? 'some' : 'someone';
  if (lemma === accentedGreekLemma('οὐδείς') || lemma === accentedGreekLemma('μηδείς')) return neuter ? 'nothing' : 'no one';
  if (lemma === accentedGreekLemma('ἑαυτοῦ')) {
    return plural ? 'themselves' : /ησ$|ην$|η$/u.test(plain) ? 'herself' : neuter && plain.endsWith('ο') ? 'itself' : 'himself';
  }
  return undefined;
}

// ---------------------------------------------------------------- phrases

const NOMINAL_POS = new Set(['noun', 'propernoun', 'adjective', 'pronoun', 'participle', 'article', 'numeral']);
const HEAD_POS = new Set(['noun', 'propernoun', 'pronoun', 'participle']);
const isInfinitive = (word: Word | undefined) => /\binf\b/u.test(word?.parsing ?? '');
const isFinite = (word: Word | undefined) => /\b(?:ind|subj|opt|imperat)\b/u.test(word?.parsing ?? '');

/** The word an article belongs to: the nearest agreeing noun, adjective, participle or pronoun ahead. */
function articleHead(words: Word[], index: number): Word | undefined {
  const article = words[index]!;
  for (let i = index + 1; i < Math.min(words.length, index + 9); i++) {
    const word = words[i]!;
    if (isFinite(word) || word.pos === 'conjunction') return undefined;
    if (article.pos === 'article' && word.pos === 'article' && agree(article.nominal, word.nominal)) return undefined;
    if (word.pos !== 'article' && NOMINAL_POS.has(word.pos)) {
      if (agree(article.nominal, word.nominal)) return word;
      // Undeclined names and unparsed words take the article right before them.
      if (!word.nominal && i === index + 1) return word;
    }
  }
  return undefined;
}

function dativeWord(word: Word, head: Word): string {
  if (word.role === 'io' || word.role === 'p') return 'to ';
  if (word.role === 'o') return '';
  if (head.pos === 'pronoun' || head.pos === 'participle' || PEOPLE.has(head.lemma)) return 'to ';
  if (head.pos === 'propernoun') return word.role === 'adv' ? 'in ' : 'to ';
  if (INSTRUMENTS.has(head.lemma)) return 'with ';
  return DAYS.has(head.lemma) ? 'on ' : 'in ';
}

function toWord(token: ReadingToken): Word | undefined {
  if (!token.lemma || !token.pos || !token.lxxAnnotation || token.lxxContextGloss) return undefined;
  const dictionary = inlineLxxGlossForToken(token) ?? inlineLxxProvisionalGlossForToken(token);
  if (!dictionary) return undefined;
  const lemma = accentedGreekLemma(token.lemma);
  const parsing = token.lxxAnnotation.parsing;
  return {
    token, lemma, parsing, pos: token.pos,
    base: BASE_BY_FORM.find((rule) => rule.lemma === lemma && rule.form.test(parsing))?.gloss ??
      BASE_OVERRIDES.get(accentedGreekLemma(`${token.pos === 'participle' || token.pos === 'infinitive' ? 'verb' : token.pos}|${token.lemma}`)) ??
      dictionary.replace(/\bposses\b/u, 'possess').replace('nessness', 'ness').replace(/(\S)\s*\([^)]*\)/gu, '$1'),
    plain: plainGreek(token.surface),
    nominal: parseNominal(token.pos, parsing),
    clause: token.syntax?.clauseId,
    role: token.syntax?.role,
  };
}

/** Glosses by word index for one verse. Words without a rule are left out and keep their dictionary gloss. */
export function lxxMorphGlosses(tokens: readonly ReadingToken[]): Map<number, string> {
  const words = tokens.map(toWord).filter((word): word is Word => Boolean(word));
  // γῆ is "earth" beside heaven, sea or abyss and "land" elsewhere ("the land of Egypt").
  const isLemma = (word: Word, lemma: string) => word.lemma === accentedGreekLemma(lemma);
  if (!words.some((word) => ['οὐρανός', 'θάλασσα', 'ἄβυσσος'].some((lemma) => isLemma(word, lemma)))) for (const word of words) if (isLemma(word, 'γῆ')) word.base = 'land';
  const result = new Map<number, string>();
  /** Cases already introduced by a preposition that is still in force. */
  let governed: { cases: Set<Case>; headSeen: boolean } | undefined;
  /** The open nominal phrase: later agreeing words do not repeat its case word. */
  let phrase: { nominal: Nominal; headSeen: boolean } | undefined;
  /** The word an article is still waiting for; genitives before it are nested ("the of the world king"). */
  let pending: Word | undefined;

  words.forEach((word, index) => {
    const previous = words[index - 1];
    const next = words[index + 1];
    const contiguous = !previous || word.token.wordIndex - previous.token.wordIndex <= 2;
    if (!contiguous) { phrase = undefined; governed = undefined; pending = undefined; }
    if (word === pending) pending = undefined;
    const directArticle = previous?.pos === 'article' && adjacent(previous, word) && agree(previous.nominal, word.nominal) ? previous : undefined;
    const transitive = /στησ(?!ομαι|η$|εται|ομεθα|εσθε|ονται)/u.test(word.plain) ? TRANSITIVE_STEM.get(word.lemma) : undefined;
    const makes = word.lemma === accentedGreekLemma('ποιέω') && word.clause !== undefined && words.some((other) =>
      other.clause === word.clause && other.role === 'o' && other.pos === 'noun' && !only(other.nominal, 'gen') && !DONE.has(other.lemma));
    const verb = transitive ?? (makes ? 'make' : undefined) ?? word.base.replace(/^to /u, '');

    // Verbs
    if (word.pos === 'verb' || word.pos === 'infinitive') {
      phrase = undefined;
      governed = undefined;
      pending = undefined;
      if (isInfinitive(word)) {
        const passive = isPassive(word, verb);
        const plainForm = passive ? `be ${pastParticiple(verb)}` : verb;
        const article = previous?.pos === 'article' && adjacent(previous, word) ? previous : undefined;
        const negatedArticle = previous?.lemma === accentedGreekLemma('μή') && words[index - 2]?.pos === 'article';
        if (article && result.get(article.token.wordIndex) !== 'to') result.set(word.token.wordIndex, passive ? `being ${pastParticiple(verb)}` : presentParticiple(verb));
        else result.set(word.token.wordIndex, article || negatedArticle ? plainForm : `to ${plainForm}`);
        return;
      }
      if (!word.parsing) return;
      const sameClause = words.filter((other) => other !== word && other.clause === word.clause);
      const hasSubject = word.clause
        ? sameClause.some((other) => other.role === 's')
        : [previous, next, words[index + 2]].some((other) => other && other.pos !== 'verb' && only(other.nominal, 'nom'));
      const before = words.slice(Math.max(0, index - 5), index);
      const negated = before.slice(-2).some((other) => other.lemma === accentedGreekLemma('μή'));
      const afterModal = before.some((other) => MODAL_CONJUNCTION.has(other.lemma));
      result.set(word.token.wordIndex, finiteGloss(word, verb, hasSubject, afterModal, negated));
      return;
    }

    if (word.pos === 'preposition') {
      phrase = undefined;
      const object = words.slice(index + 1, index + 4).find((other) => other.nominal || isInfinitive(other));
      // Prepositions never govern a nominative or vocative, so "neut nom/voc/acc" means accusative.
      const cases = [...(object?.nominal?.cases ?? [])].filter((c) => c !== 'nom' && c !== 'voc');
      governed = { cases: new Set<Case>(cases.length ? cases : ['gen', 'dat', 'acc']), headSeen: false };
      const senses = PREPOSITIONS[word.lemma];
      const sense = senses && cases.length === 1 ? senses[cases[0]!] : undefined;
      if (sense) result.set(word.token.wordIndex, sense);
      return;
    }

    if (!NOMINAL_POS.has(word.pos)) {
      if (word.lemma === accentedGreekLemma('ἄν') && (previous?.pos === 'pronoun' || previous?.pos === 'conjunction')) result.set(word.token.wordIndex, 'ever');
      else if (word.base !== inlineLxxGlossForToken(word.token)) result.set(word.token.wordIndex, word.base);
      if (POSTPOSITIVE.has(word.lemma)) return;
      phrase = undefined;
      if (COORDINATOR.has(word.lemma)) { if (governed) governed = { ...governed, headSeen: false }; } else governed = undefined;
      return;
    }

    // An undeclined name after the noun it depends on: "sons" + "of Israel".
    const { nominal } = word;
    if (!nominal) {
      const noun = previous?.pos === 'pronoun' ? words[index - 2] : previous;
      if (word.pos === 'propernoun' && adjacent(previous, word) && noun?.pos === 'noun' && !only(noun.nominal, 'voc') && noun.role === word.role &&
          (TAKES_NAME.has(noun.lemma) || (word.lemma === accentedGreekLemma('Ἰσραήλ') && !PEOPLE.has(word.lemma)))) {
        result.set(word.token.wordIndex, `of ${word.base}`);
      }
      if (phrase) phrase.headSeen = true;
      if (governed) governed.headSeen = true;
      return;
    }

    // Case word
    if (governed && !only(nominal, 'gen') && ![...nominal.cases].some((c) => governed!.cases.has(c))) governed = undefined;
    const nested = Boolean(pending && only(nominal, 'gen') && (word.pos === 'pronoun' || !agree(pending.nominal, nominal)));
    const sameHead = phrase && agree(phrase.nominal, nominal);
    const head = HEAD_POS.has(word.pos) ? word : articleHead(words, index) ?? word;
    let caseWord = '';
    const byPreposition = Boolean(governed && !governed.headSeen && [...nominal.cases].some((c) => governed!.cases.has(c)));
    if (nested) {
      if (!(previous !== undefined && previous.token.wordIndex === word.token.wordIndex - 1 && agree(previous.nominal, nominal) && previous.pos !== 'noun')) caseWord = 'of ';
    } else if (only(nominal, 'gen')) {
      const startsNew = !sameHead || (phrase!.headSeen && word.pos !== 'adjective' && !(word.pos === 'article' && (head === word || head.pos === 'adjective')));
      const phraseMates = words.filter((other) => other.clause === word.clause && other.role === word.role && other !== word);
      // Subject of a genitive absolute, or the object of a verb that takes the genitive.
      const standsAlone = Boolean(word.clause) && (word.role === 's' || word.role === 'o') &&
        !phraseMates.some((other) => other.nominal && !only(other.nominal, 'gen') && other.pos !== 'participle') && !(sameHead && phrase!.headSeen) &&
        !(previous?.pos === 'noun' && only(previous.nominal, 'gen'));
      if (startsNew && !byPreposition && !standsAlone) caseWord = 'of ';
    } else if (only(nominal, 'dat')) {
      if (!sameHead && !byPreposition) caseWord = dativeWord(word, head);
      // "listen to" + "to the heaven" needs only one "to".
      if (caseWord === 'to ' && word.clause && words.some((other) => other.clause === word.clause && isFinite(other) && / to$/u.test(other.base))) caseWord = '';
    } else if (only(nominal, 'voc') && word.pos !== 'adjective' && !sameHead && previous?.pos !== 'interjection') {
      caseWord = 'O ';
    }

    if (!phrase || (!nested && (!sameHead || caseWord))) phrase = { nominal, headSeen: false };
    if (word.pos === 'article' && head !== word && !nested) pending = head;
    if (!nested && (HEAD_POS.has(word.pos) || (word.pos === 'adjective' && head === word && !agree(nominal, next?.nominal)))) {
      phrase!.headSeen = true;
      if (governed && [...nominal.cases].some((c) => governed!.cases.has(c))) governed.headSeen = true;
    }

    // The word itself
    let core = word.base;
    if (word.pos === 'article') {
      if (isInfinitive(next) || (next?.lemma === accentedGreekLemma('μή') && isInfinitive(words[index + 2]))) {
        result.set(word.token.wordIndex, only(nominal, 'gen') && !byPreposition ? 'to' : 'the');
        phrase = undefined;
        return;
      }
      if (head === word) {
        const following = words.slice(index + 1).find((other) => !POSTPOSITIVE.has(other.lemma));
        const neuter = nominal.genders.size === 1 && nominal.genders.has('neut');
        if (following && nominal.cases.has('nom') && isFinite(following)) core = nominal.plural ? 'they' : 'he';
        else if (following?.pos === 'preposition' || following?.pos === 'article' || following?.pos === 'adverb') {
          core = neuter ? (nominal.plural ? 'the things' : 'the thing') : nominal.plural ? 'the ones' : 'the one';
        }
        if (!nested) phrase!.headSeen = true;
      } else if (caseWord && head.pos === 'propernoun') {
        // "to Moses", not "to the Moses"
        core = '';
      }
    } else if (word.pos === 'participle') {
      core = participleGloss(word, verb, directArticle);
    } else if (word.pos === 'pronoun') {
      core = pronounGloss(word, directArticle) ?? core;
      if (word.lemma === accentedGreekLemma('τις') && [previous, next].some((other) => other?.pos === 'noun' && agree(other.nominal, nominal))) core = 'a certain';
    } else if (word.pos === 'noun') {
      core = core.replace(/^an? (?=\S)/u, '');
      if (nominal.plural) core = core === 'God' ? 'gods' : pluralNoun(core);
    } else if (word.pos === 'adjective') {
      core = core.replace(/^an? (?=\S)/u, '');
      if (word.lemma === accentedGreekLemma('πολύς') && nominal.plural) core = 'many';
      else if (word.lemma === accentedGreekLemma('ὀλίγος') && nominal.plural) core = 'few';
      else if (word.lemma === accentedGreekLemma('πᾶς') && nominal.plural === false && next?.pos !== 'article' && previous?.pos !== 'article' &&
        (next?.pos === 'noun' || next?.pos === 'adjective')) core = 'every';
    }
    result.set(word.token.wordIndex, `${caseWord}${caseWord && core.startsWith(caseWord) ? core.slice(caseWord.length) : core}`.trim());
  });
  return result;
}
