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
  participle: 'A verbal adjective (“-ing/-ed”). It can describe a noun, stand as one (“the one who…”), or set the scene for a main verb.',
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

function lxxParsingChips(parsing: string, pos: PartOfSpeech | undefined): string[] {
  const trimmed = parsing.trim();
  if (!trimmed) return [];
  const tenses = new Set<string>();
  const voices = new Set<string>();
  const moods = new Set<string>();
  const cases = new Set<string>();
  const persons = new Set<string>();
  const genders = new Set<string>();
  const numbers = new Set<string>();
  const degrees = new Set<string>();
  const extras = new Set<string>();

  const MAP_TENSE: Record<string, string> = {
    pres: 'pres', present: 'pres', imperf: 'impf', impf: 'impf', imperfect: 'impf',
    fut: 'fut', future: 'fut', aor: 'aor', aorist: 'aor', perf: 'pf', pf: 'pf', perfect: 'pf',
    plup: 'plpf', pluperf: 'plpf', plpf: 'plpf', pluperfect: 'plpf',
  };
  const MAP_VOICE: Record<string, string> = {
    act: 'act', active: 'act', mid: 'mid', middle: 'mid', pass: 'pass', passive: 'pass',
    'mid/pass': 'm/p', 'm/p': 'm/p', middlepassive: 'm/p', dep: 'mid',
  };
  const MAP_MOOD: Record<string, string> = {
    ind: 'ind', indicative: 'ind', subj: 'subj', subjunctive: 'subj',
    opt: 'opt', optative: 'opt', imperat: 'impv', impv: 'impv', imperative: 'impv',
    inf: 'inf', infinitive: 'inf', part: 'ptcp', ptc: 'ptcp', ptcp: 'ptcp', participle: 'ptcp',
  };
  const MAP_CASE: Record<string, string> = {
    nom: 'nom', nominative: 'nom', gen: 'gen', genitive: 'gen',
    dat: 'dat', dative: 'dat', acc: 'acc', accusative: 'acc', voc: 'voc', vocative: 'voc',
  };
  const MAP_PERSON: Record<string, string> = {
    '1st': '1', '1': '1', first: '1', '2nd': '2', '2': '2', second: '2', '3rd': '3', '3': '3', third: '3',
  };
  const MAP_GENDER: Record<string, string> = {
    masc: 'm', masculine: 'm', m: 'm', fem: 'f', feminine: 'f', f: 'f',
    neut: 'n', neuter: 'n', n: 'n', comm: 'c', common: 'c', c: 'c',
  };
  const MAP_NUMBER: Record<string, string> = {
    sg: 'sg', singular: 'sg', du: 'du', dual: 'du', pl: 'pl', plural: 'pl',
  };
  const MAP_DEGREE: Record<string, string> = {
    comp: 'comp', comparative: 'comp', superl: 'superl', superlative: 'superl',
  };

  for (const alt of trimmed.split(/\s+or\s+/iu)) {
    for (const raw of alt.trim().split(/\s+/u)) {
      const lower = raw.toLowerCase();
      if (MAP_VOICE[lower]) { voices.add(MAP_VOICE[lower]!); continue; }
      const parts = lower.split('/');
      let matchedAny = false;
      for (const part of parts) {
        if (MAP_TENSE[part]) { tenses.add(MAP_TENSE[part]!); matchedAny = true; }
        else if (MAP_VOICE[part]) { voices.add(MAP_VOICE[part]!); matchedAny = true; }
        else if (MAP_MOOD[part]) { moods.add(MAP_MOOD[part]!); matchedAny = true; }
        else if (MAP_CASE[part]) { cases.add(MAP_CASE[part]!); matchedAny = true; }
        else if (MAP_PERSON[part]) { persons.add(MAP_PERSON[part]!); matchedAny = true; }
        else if (MAP_GENDER[part]) { genders.add(MAP_GENDER[part]!); matchedAny = true; }
        else if (MAP_NUMBER[part]) { numbers.add(MAP_NUMBER[part]!); matchedAny = true; }
        else if (MAP_DEGREE[part]) { degrees.add(MAP_DEGREE[part]!); matchedAny = true; }
        else if (part === 'indecl' || part === 'indeclinable') { extras.add('indecl'); matchedAny = true; }
      }
      if (!matchedAny && lower) extras.add(lower);
    }
  }

  const joinSet = (s: Set<string>) => {
    if (s.size === 0) return '';
    if (s.has('mid') && s.has('pass') && s.size === 2) return 'm/p';
    return [...s].join('/');
  };

  const chips: string[] = [];
  const verbal = pos === 'verb' || pos === 'participle' || pos === 'infinitive' || tenses.size > 0 || moods.size > 0;
  if (verbal) {
    for (const s of [tenses, voices, moods, persons, genders, numbers, cases]) {
      const val = joinSet(s);
      if (val) chips.push(val);
    }
  } else {
    for (const s of [cases, persons, genders, numbers, degrees]) {
      const val = joinSet(s);
      if (val) chips.push(val);
    }
  }
  for (const ex of extras) chips.push(ex);
  return chips;
}

/** Ordered compact chips for a token's parsing, e.g. ["impf","act","ind","3","sg"]. */
export function morphChips(token: ReadingToken): string[] {
  const m: Morphology | undefined = token.morphology;
  if (!m) {
    if (token.lxxAnnotation?.parsing) {
      return lxxParsingChips(token.lxxAnnotation.parsing, token.pos);
    }
    return [];
  }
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

const CHIP_HELP: Record<string, string> = {
  // Greek cases
  nom: 'Nominative case — usually the grammatical subject or predicate noun.',
  gen: 'Genitive case — expresses possession, source, separation, or description (“of …”).',
  dat: 'Dative case — indirect object (“to/for …”), instrument (“by/with …”), or location (“in …”).',
  acc: 'Accusative case — usually the direct object of a verb or extent/direction.',
  voc: 'Vocative case — direct address (calling someone by name or title).',
  // Greek tenses / aspects
  pres: 'Present — ongoing, repeated, or general action (present time in the indicative).',
  impf: 'Imperfect — ongoing, repeated, or background action in past time.',
  fut: 'Future — action expected or promised in the future.',
  aor: 'Aorist — summary/undefined aspect viewing the action as a whole (usually past in the indicative).',
  pf: 'Perfect — completed action with continuing results or state.',
  futperf: 'Future perfect — action that will stand completed at a future time.',
  plpf: 'Pluperfect — completed action whose resulting state existed in past time.',
  // Greek voices
  act: 'Active voice — the subject performs the action.',
  mid: 'Middle voice — the subject acts with personal involvement, interest, or on itself.',
  pass: 'Passive voice — the subject receives the action.',
  'm/p': 'Middle or passive form — context determines whether middle or passive.',
  // Greek moods
  ind: 'Indicative mood — states an assertion or asks a question of fact.',
  subj: 'Subjunctive mood — probability, purpose, exhortation (“let us …”), or hypothetical action.',
  opt: 'Optative mood — wish, prayer (“may it be …”), or remote possibility.',
  impv: 'Imperative mood — direct command, request, or entreaty.',
  inf: 'Infinitive — verbal noun (“to …”) expressing purpose, result, or verbal complement.',
  ptcp: 'Participle — verbal adjective (“-ing/-ed”): describes a noun, stands as one (“the one who…”), or sets the scene for a main verb, sometimes with its own subject in the genitive.',
  // Person, gender, number, degree
  '1': '1st person — speaker (“I” / “we”).',
  '2': '2nd person — addressee (“you”).',
  '3': '3rd person — spoken about (“he / she / it / they”).',
  m: 'Masculine grammatical gender.',
  f: 'Feminine grammatical gender.',
  n: 'Neuter grammatical gender.',
  c: 'Common gender — same form for masculine and feminine.',
  sg: 'Singular — one.',
  du: 'Dual — a pair (two).',
  pl: 'Plural — more than one.',
  pos: 'Positive degree — basic adjective/adverb form.',
  comp: 'Comparative degree (“more … / -er”).',
  superl: 'Superlative degree (“most … / -est”).',
  indecl: 'Indeclinable — does not change form for case or number (common for Hebrew names).',
  // Hebrew states & language
  abs: 'Absolute state — standalone noun form (not bound to a following noun).',
  cstr: 'Construct state — bound to the following noun in an “of” chain (construct chain).',
  det: 'Determined (emphatic) state — Aramaic definite form (“the …”).',
  aramaic: 'Aramaic — this word is in Biblical Aramaic rather than Hebrew.',
  // Hebrew conjugations (extra.type)
  qatal: 'Qatal (perfect / suffix conjugation) — completed action, state, or past/present-perfect sense.',
  yiqtol: 'Yiqtol (imperfect / prefix conjugation) — incomplete, habitual, future, or modal action.',
  wayyiqtol: 'Wayyiqtol (waw-consecutive imperfect) — narrative past sequence (“and he/she …”).',
  weqatal: 'Weqatal (waw-consecutive perfect) — sequential future, habitual, or instructional action.',
  jussive: 'Jussive — indirect command, wish, or blessing (“let … / may …”).',
  cohortative: 'Cohortative — 1st-person resolve or entreaty (“let me/us …”).',
  imperative: 'Imperative — direct command or request.',
  participleactive: 'Active participle — verbal adjective describing an ongoing actor (“one who …”).',
  participlepassive: 'Passive participle — verbal adjective describing a resulting state (“having been …”).',
  infinitiveconstruct: 'Infinitive construct — verbal noun (“to …”), often with prepositions for purpose or time.',
  infinitiveabsolute: 'Infinitive absolute — intensifies a finite verb (“surely …”) or acts adverbially.',
  // Hebrew stems (binyanim)
  qal: 'Qal stem — basic, simple active verbal stem.',
  niphal: 'Niphal stem — simple passive or reflexive counterpart to Qal.',
  piel: 'Piel stem — intensive, factitive, or resultative active stem.',
  pual: 'Pual stem — passive counterpart to Piel.',
  hiphil: 'Hiphil stem — causative active stem (“to cause to …”).',
  hophal: 'Hophal stem — passive counterpart to Hiphil (“to be caused to …”).',
  hithpael: 'Hithpael stem — reflexive or reciprocal stem (“to … oneself / one another”).',
  polel: 'Polel stem — intensive active stem (hollow/geminate counterpart to Piel).',
  polal: 'Polal stem — passive counterpart to Polel.',
  hithpolel: 'Hithpolel stem — reflexive/reciprocal counterpart to Polel.',
  peal: 'Peal stem — basic Aramaic active stem (equivalent to Hebrew Qal).',
  pael: 'Pael stem — Aramaic intensive active stem (equivalent to Hebrew Piel).',
  haphel: 'Haphel stem — Aramaic causative stem (equivalent to Hebrew Hiphil).',
  aphel: 'Aphel stem — Aramaic causative stem (equivalent to Hebrew Hiphil).',
  hithpeel: 'Hithpeel stem — Aramaic passive/reflexive of Peal.',
  hithpaal: 'Hithpaal stem — Aramaic passive/reflexive of Pael.',
  // Rarer Hebrew stems
  qalpassive: 'Qal passive stem — passive counterpart to Qal.',
  poel: 'Poel stem — active stem, a variant of Piel with a long first vowel.',
  poal: 'Poal stem — passive counterpart to Poel.',
  palel: 'Palel stem — rare variant of Piel that repeats the last root letter.',
  pilel: 'Pilel stem — rare variant of Piel that repeats the last root letter.',
  pulal: 'Pulal stem — rare passive stem that repeats the last root letter.',
  pealal: 'Pealal stem — rare stem that repeats the last two root letters.',
  pilpel: 'Pilpel stem — counterpart to Piel that repeats a two-letter root.',
  polpal: 'Polpal stem — passive counterpart to Pilpel.',
  hithpalpel: 'Hithpalpel stem — reflexive/reciprocal counterpart to Pilpel.',
  nithpael: 'Nithpael stem — rare passive/reflexive stem blending Niphal and Hithpael.',
  // Rarer Aramaic stems
  peil: 'Peil stem — Aramaic passive counterpart to Peal.',
  shaphel: 'Shaphel stem — Aramaic causative stem formed with sh- (similar to Haphel).',
  saphel: 'Saphel stem — Aramaic causative stem formed with s- (similar to Haphel).',
  hishtaphel: 'Hishtaphel stem — Aramaic passive/reflexive of Shaphel.',
  ithpeel: 'Ithpeel stem — Aramaic passive/reflexive of Peal (variant of Hithpeel).',
  ithpaal: 'Ithpaal stem — Aramaic passive/reflexive of Pael (variant of Hithpaal).',
  ithpoel: 'Ithpoel stem — rare Aramaic passive/reflexive stem, a variant of Ithpaal.',
  // Non-verbal types the source gives to a few words it classes as verbs
  common: 'Common noun — the source tags this form as a noun.',
  proper: 'Proper noun — the source tags this form as a name.',
  adjective: 'Adjective — the source tags this form as an adjective.',
  relative: 'Relative — the source tags this form as a relative word (“who / which”).',
};

/** Brief plain-language explanation for a parsing chip (handles slash-joined alternatives). */
export function chipHelp(chip: string): string {
  // MACULA Hebrew spells some values with a space ("infinitive construct").
  const lower = chip.toLowerCase().replace(/\s+/gu, '');
  if (lower.startsWith('unknown:')) return 'The source data does not identify this part of the parsing.';
  if (CHIP_HELP[lower]) return CHIP_HELP[lower]!;
  if (lower.includes('/')) {
    const parts = lower.split('/').map((p) => CHIP_HELP[p]).filter(Boolean);
    if (parts.length > 0) return parts.join(' Or: ');
  }
  return '';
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
