import { describe, expect, it } from 'vitest';
import type { ReadingToken } from '@/domain/schema';
import { pastParticiple, pastTense, pluralNoun, presentParticiple, thirdPerson } from '@/io/englishInflection';
import { LXX_SOURCE } from '@/io/lxxBooks';
import { lxxMorphGlosses } from '@/io/lxxMorphGloss';

type Row = [surface: string, lemma: string, pos: ReadingToken['pos'], parsing: string, clauseAndRole?: string];

/** Glosses for a run of words; `1s` = clause 1, subject. */
function gloss(...rows: Row[]): string {
  const tokens = rows.map(([surface, lemma, pos, parsing, tag], index): ReadingToken => ({
    id: String(index), sourceId: LXX_SOURCE, testament: 'ot', language: 'grc', book: 'Genesis', bookNum: 1, chapter: 1, verse: 1,
    wordIndex: index + 1, subIndex: 0, surface, lemma, pos, provenance: 'converted',
    lxxAnnotation: { parsing, confidence: 'high', verseLabel: '1' },
    ...(tag ? { syntax: { clauseId: `c${tag[0]}`, role: tag.slice(1) || undefined } } : {}),
  }));
  const glosses = lxxMorphGlosses(tokens);
  return tokens.map((token) => glosses.get(token.wordIndex) ?? '·').join(' | ');
}

const tagged = ([surface, lemma, pos, parsing]: Row, tag: string): Row => [surface, lemma, pos, parsing, tag];
const EN: Row = ['ἐν', 'ἐν', 'preposition', ''];
const TO_DAT: Row = ['τῷ', 'ὁ', 'article', 'masc/neut dat sg'];
const TOU: Row = ['τοῦ', 'ὁ', 'article', 'masc/neut gen sg'];
const O: Row = ['ὁ', 'ὁ', 'article', 'masc nom sg'];

describe('LXX glosses that follow the morphology', () => {
  it('gives a dative phrase one case word, and none after a preposition', () => {
    expect(gloss(['ὀργῇ', 'ὀργή', 'noun', 'fem dat sg'])).toBe('in wrath');
    expect(gloss(TO_DAT, ['οἴκῳ', 'οἶκος', 'noun', 'masc dat sg'], TO_DAT, ['ἁγίῳ', 'ἅγιος', 'adjective', 'masc dat sg'])).toBe('to the | house | the | holy');
    expect(gloss(EN, TO_DAT, ['οἴκῳ', 'οἶκος', 'noun', 'masc dat sg'])).toBe('· | the | house');
  });

  it('uses "to" for people and "with" for means', () => {
    expect(gloss(['εἶπεν', 'λέγω', 'verb', 'aor ind act 3rd sg', '1v'], tagged(TO_DAT, '1io'), ['Μωυσῇ', 'Μωυσῆς', 'propernoun', 'masc dat sg', '1io'])).toBe('he said | to | Moses');
    expect(gloss(['ῥομφαίᾳ', 'ῥομφαία', 'noun', 'fem dat sg'])).toMatch(/^with /u);
  });

  it('marks each genitive, including one nested in another phrase', () => {
    expect(gloss(['ἐκ', 'ἐκ', 'preposition', ''], TOU, ['οἴκου', 'οἶκος', 'noun', 'masc gen sg'], TOU, ['πατρός', 'πατήρ', 'noun', 'masc gen sg'], ['σου', 'σύ', 'pronoun', '2nd gen sg']))
      .toBe('· | the | house | of the | father | of you');
    expect(gloss(O, TOU, ['κόσμου', 'κόσμος', 'noun', 'masc gen sg'], ['βασιλεὺς', 'βασιλεύς', 'noun', 'masc nom sg'])).toBe('the | of the | world | king');
  });

  it('adds a pronoun only when the clause has no subject', () => {
    expect(gloss(['ἔλαβεν', 'λαμβάνω', 'verb', 'aor ind act 3rd sg', '1v'])).toBe('he took');
    expect(gloss(['ἔλαβεν', 'λαμβάνω', 'verb', 'aor ind act 3rd sg', '1v'], tagged(O, '1s'), ['ἀνὴρ', 'ἀνήρ', 'noun', 'masc nom sg', '1s'])).toBe('took | the | man');
  });

  it('follows tense, mood and voice', () => {
    const verb = (surface: string, lemma: string, parsing: string) => gloss([surface, lemma, 'verb', parsing, '1v']);
    expect(verb('δώσω', 'δίδωμι', 'fut ind act 1st sg')).toBe('I will give');
    expect(verb('ἔγραφον', 'γράφω', 'imperf ind act 3rd pl')).toBe('they were writing');
    expect(verb('γέγραπται', 'γράφω', 'perf ind mid/pass 3rd sg')).toBe('it has been written');
    expect(verb('ἐπατάχθη', 'πατάσσω', 'aor ind pass 3rd sg')).toBe('he was struck');
    expect(verb('ἰάθημεν', 'ἰάομαι', 'aor ind pass 1st pl')).toMatch(/^we were /u);
    expect(verb('ἐπορεύθη', 'πορεύομαι', 'aor ind pass 3rd sg')).toBe('he went');
    expect(verb('γενηθήτω', 'δίδωμι', 'aor imperat act 3rd sg')).toBe('let him give');
    expect(verb('δοῦναι', 'δίδωμι', 'aor inf act')).toBe('to give');
  });

  it('chooses the sense of a preposition by case', () => {
    const autos = (surface: string, parsing: string): Row => [surface, 'αὐτός', 'pronoun', parsing];
    expect(gloss(['μετ᾽', 'μετά', 'preposition', ''], autos('αὐτοῦ', '3rd gen sg'))).toBe('with | him');
    expect(gloss(['μετὰ', 'μετά', 'preposition', ''], ['ταῦτα', 'οὗτος', 'pronoun', 'neut nom/voc/acc pl'])).toBe('after | these');
  });

  it('uses the usual LXX sense of frequent words', () => {
    expect(gloss(['παρεμβολῆς', 'παρεμβολή', 'noun', 'fem gen sg'])).toBe('of camp');
    expect(gloss(['ἔπεσεν', 'πίπτω', 'verb', 'aor ind act 3rd sg', '1v'])).toBe('he fell');
    expect(gloss(['ἤρξατο', 'ἄρχω', 'verb', 'aor ind mid 3rd sg', '1v'])).toBe('he began');
    expect(gloss(['ἦρξεν', 'ἄρχω', 'verb', 'aor ind act 3rd sg', '1v'])).toBe('he ruled');
    expect(gloss(['ἀπολοῦνται', 'ἀπόλλυμι', 'verb', 'fut ind mid 3rd pl', '1v'])).toBe('they will perish');
  });

  it('reads γῆ as "land" unless the verse also names heaven, sea or abyss', () => {
    const land: Row = ['γῆς', 'γῆ', 'noun', 'fem gen sg'];
    expect(gloss(land)).toBe('of land');
    expect(gloss(['οὐρανοῦ', 'οὐρανός', 'noun', 'masc gen sg'], land)).toMatch(/earth$/u);
  });

  it('keeps the dictionary gloss when there is no parsing', () => {
    expect(gloss(['ἔλαβεν', 'λαμβάνω', 'verb', ''])).toBe('·');
  });
});

describe('English inflection', () => {
  it('inflects the first verb and the head noun', () => {
    expect(pastTense('go out')).toBe('went out');
    expect(pastParticiple('take up')).toBe('taken up');
    expect(presentParticiple('dwell in')).toBe('dwelling in');
    expect([presentParticiple('sit'), presentParticiple('die'), presentParticiple('see'), presentParticiple('make')]).toEqual(['sitting', 'dying', 'seeing', 'making']);
    expect([thirdPerson('carry up'), thirdPerson('have')]).toEqual(['carries up', 'has']);
    expect(['burnt offering', 'city', 'man', 'Gentiles', 'righteousness', 'holy one'].map(pluralNoun)).toEqual(['burnt offerings', 'cities', 'men', 'Gentiles', 'righteousness', 'holy ones']);
  });
});
