import { describe, expect, it } from 'vitest';
import { transliterateGreek } from '@/io/transliterate';

describe('transliterateGreek', () => {
  it.each([
    ['ἀπέθανεν', 'apethanen'],
    ['ἠγάπησεν', 'ēgapēsen'],
    ['λόγῳ', 'logō'],
    ['Ὁ', 'Ho'],
    ['ὁ', 'ho'],
    ['Ἁγ', 'Hag'],
    ['ῥῆμα', 'rhēma'],
    ['Πύρρος', 'Pyrros'],
    ['πύῤῥος', 'pyrrhos'],
    ['θεοῦ', 'theou'],
    ['Χριστός', 'Christos'],
    ['φῶς', 'phōs'],
    ['ψυχή', 'psychē'],
    ['ξένος', 'xenos'],
    ['ἄγγελος', 'angelos'],
    ['ἀνάγκη', 'anankē'],
    ['σάλπιγξ', 'salpinx'],
    ['ἐλέγχω', 'elenchō'],
    ['αὐτός', 'autos'],
    ['εὗρεν', 'heuren'],
    ['ηὔξανεν', 'ēuxanen'],
    ['υἱός', 'huios'],
    ['οὗτος', 'houtos'],
    ['οἱ', 'hoi'],
    ['Μωϋσῆς', 'Mōysēs'],
    ['πραΰς', 'prays'],
    ['Ἠσαΐας', 'Ēsaias'],
    ['ἀλλ’', 'all’'],
    ['δι᾽', 'di’'],
    ['καί,', 'kai'],
    ['θεός.', 'theos'],
    ['τίς;', 'tis'],
    ['ἀλλ’·', 'all’'],
    ['ΚΑΙ', 'KAI'],
    ['·', ''],
  ])('%s -> %s', (greek, latin) => {
    expect(transliterateGreek(greek.normalize('NFC'))).toBe(latin);
    expect(transliterateGreek(greek.normalize('NFD'))).toBe(latin);
  });
});
