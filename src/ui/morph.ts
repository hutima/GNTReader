import type { Morphology, PartOfSpeech, ReadingToken } from '@/domain/schema';
import { tidyGloss } from '@/domain/normalize';

/**
 * Compact morphology chips (abbreviation scheme adopted from the reference
 * app). Unknown values pass through verbatim — the vocabularies are open.
 */

const ABBR: Record<string, string> = {
  // case
  nominative: 'nom',
  genitive: 'gen',
  dative: 'dat',
  accusative: 'acc',
  vocative: 'voc',
  // number
  singular: 'sg',
  dual: 'du',
  plural: 'pl',
  // gender
  masculine: 'm',
  feminine: 'f',
  neuter: 'n',
  common: 'c',
  both: 'c',
  // tense
  present: 'pres',
  imperfect: 'impf',
  future: 'fut',
  aorist: 'aor',
  perfect: 'pf',
  pluperfect: 'plpf',
  // voice
  active: 'act',
  middle: 'mid',
  passive: 'pass',
  middlepassive: 'm/p',
  // mood
  indicative: 'ind',
  subjunctive: 'subj',
  optative: 'opt',
  imperative: 'impv',
  infinitive: 'inf',
  participle: 'ptcp',
  // person
  first: '1',
  second: '2',
  third: '3',
  // degree
  positive: 'pos',
  comparative: 'comp',
  superlative: 'superl',
  // Hebrew state
  absolute: 'abs',
  construct: 'cstr',
  determined: 'det',
};

const POS_LABEL: Record<PartOfSpeech, string> = {
  noun: 'noun',
  propernoun: 'proper noun',
  pronoun: 'pronoun',
  verb: 'verb',
  participle: 'participle',
  infinitive: 'infinitive',
  adjective: 'adjective',
  adverb: 'adverb',
  article: 'article',
  preposition: 'preposition',
  conjunction: 'conjunction',
  particle: 'particle',
  interjection: 'interjection',
  numeral: 'numeral',
  determiner: 'determiner',
  unknown: '—',
};

export function posLabel(pos: PartOfSpeech | undefined): string {
  return pos ? POS_LABEL[pos] : '—';
}

/** Plain-language definition of a part of speech, for the help tooltip. */
const POS_HELP: Record<PartOfSpeech, string> = {
  noun: 'Names a person, place, thing, or idea.',
  propernoun: 'A name — a specific person or place.',
  pronoun: 'Stands in for a noun (I, you, he, this, who).',
  verb: 'Expresses an action or a state of being.',
  participle: 'A verbal adjective (an “-ing/-ed” form) that can modify a noun.',
  infinitive: 'The unmarked verbal noun (“to …”).',
  adjective: 'Describes or qualifies a noun.',
  adverb: 'Modifies a verb, an adjective, or another adverb.',
  article: 'The definite article (“the”).',
  preposition: 'Relates a noun/pronoun to another word (in, with, through).',
  conjunction: 'Joins words, phrases, or clauses (and, but, because).',
  particle: 'A small function word (negation, emphasis) that does not inflect.',
  interjection: 'An exclamation (e.g. “behold!”).',
  numeral: 'A number word.',
  determiner: 'Specifies a noun (this, some, each).',
  unknown: 'Part of speech not classified in the source.',
};

export function posHelp(pos: PartOfSpeech | undefined): string {
  return pos ? (POS_HELP[pos] ?? '') : '';
}

/** Human-readable expansion of a token's parse, for the morph-code tooltip. */
export function describeMorph(token: ReadingToken): string {
  const parts: string[] = [];
  const label = posLabel(token.pos);
  if (label && label !== '—') parts.push(label);
  const m = token.morphology;
  if (m) {
    for (const v of [
      m.tense,
      m.voice,
      m.mood,
      m.case,
      m.gender,
      m.number,
      m.person,
      m.state,
      m.degree,
    ]) {
      if (v) parts.push(v);
    }
    if (m.extra?.stem) parts.push(m.extra.stem);
    if (m.extra?.type) parts.push(m.extra.type);
    if (m.extra?.lang === 'A') parts.push('Aramaic');
  }
  return parts.join(' · ');
}

function abbr(v: string): string {
  return ABBR[v] ?? v;
}

/** Ordered compact chips for a token's parsing, e.g. ["impf","act","ind","3","sg"]. */
export function morphChips(token: ReadingToken): string[] {
  const m: Morphology | undefined = token.morphology;
  if (!m) return [];
  const chips: string[] = [];
  const verbal =
    token.pos === 'verb' || token.pos === 'participle' || token.pos === 'infinitive';

  if (verbal) {
    for (const v of [m.tense, m.voice, m.mood]) if (v) chips.push(abbr(v));
    // Hebrew verbal system: binyan + conjugation instead of tense/voice/mood.
    if (token.language === 'hbo') {
      if (m.extra?.stem) chips.push(m.extra.stem);
      if (m.extra?.type) chips.push(m.extra.type);
    }
    if (m.person) chips.push(abbr(m.person));
    if (m.gender) chips.push(abbr(m.gender));
    if (m.number) chips.push(abbr(m.number));
    if (m.case) chips.push(abbr(m.case)); // participles decline
  } else {
    if (m.case) chips.push(abbr(m.case));
    if (m.person) chips.push(abbr(m.person));
    if (m.gender) chips.push(abbr(m.gender));
    if (m.number) chips.push(abbr(m.number));
    if (m.state) chips.push(abbr(m.state));
    if (m.degree) chips.push(abbr(m.degree));
  }
  if (m.extra?.lang === 'A') chips.push('Aramaic');
  return chips;
}

const LXX_PARSE_TERMS: Record<string, string> = {
  pres: 'present', imperf: 'imperfect', fut: 'future', aor: 'aorist',
  perf: 'perfect', plup: 'pluperfect', pluperf: 'pluperfect', ind: 'indicative', subj: 'subjunctive',
  opt: 'optative', imperat: 'imperative', inf: 'infinitive', part: 'participle', ptcp: 'participle',
  act: 'active', mid: 'middle', pass: 'passive', masc: 'masculine',
  fem: 'feminine', neut: 'neuter', nom: 'nominative', gen: 'genitive',
  dat: 'dative', acc: 'accusative', voc: 'vocative', sg: 'singular', pl: 'plural',
};

export function expandLxxParsing(parsing: string): string {
  return parsing.replace(/\b[a-z]+\b/gu, (word) => LXX_PARSE_TERMS[word] ?? word);
}

/** Display gloss for a token ("he.created" → "he created"); '—' when absent. */
export function displayGloss(token: ReadingToken): string {
  const g = tidyGloss(token.gloss);
  return g || '—';
}
