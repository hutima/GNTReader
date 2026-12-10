import assert from 'node:assert/strict';
import test from 'node:test';
import { createMatcher, createNtIndex, parseStepLexicon } from './lxx-crosswalk.mjs';

const row = (id, head, pos, disambiguation = id + ' =', unified = id) =>
  [id, disambiguation, unified, head, '', pos, 'shared English gloss'].join('\t');
const token = (lemma, strong, pos = 'verb', verse = 1, bookNum = 1) =>
  ({ lemma, strong, pos, verse, bookNum, chapter: 1 });
const makeMatcher = (rows, tokens, study) =>
  createMatcher(parseStepLexicon(rows.join('\n')), createNtIndex(tokens), study);

test('matches decomposed accented lemmas and verbal forms with unique verse examples', () => {
  const match = makeMatcher(
    [row('G0025', 'ἀγαπάω', 'G:V')],
    [token('ἀγαπάω', '25'), token('ἀγαπάω', '25', 'infinitive'),
      token('ἀγαπάω', '25', 'participle', 2), token('ἀγαπάω', '25', 'verb', 3, 2)],
    { 25: { t: 4 } },
  );
  assert.deepEqual(match('ἀγαπάω'.normalize('NFD'), 'participle'), {
    status: 'matched', strong: '25',
    target: ['ἀγαπάω', 'G0025', 4, [[1, 1, 1], [2, 1, 3], [1, 1, 2]]],
  });
  assert.equal(match('ἀγαπάω', 'infinitive').status, 'matched');
  assert.equal(match('ἀγάπαω', 'verb').status, 'unmatched');
  assert.equal(match('ἀγαπάω', 'noun').status, 'unmatched');
  assert.equal(match('ἀγαπᾶν', 'infinitive').status, 'unmatched');
});

test('distinguishes accent-sensitive homographs and respects compatible POS', () => {
  const match = makeMatcher(
    [row('G5100', 'τις', 'G:Q'), row('G5101', 'τίς', 'G:Q'),
      row('G3056', 'λόγος', 'G:N-M/F'), row('G6001', 'λόγος', 'G:V')],
    [token('τίς', '5101', 'pronoun'), token('λόγος', '3056', 'noun')],
    { 5101: { t: 1 }, 3056: { t: 1 } },
  );
  assert.equal(match('τίς', 'pronoun').strong, '5101');
  assert.equal(match('τις', 'pronoun').status, 'unmatched');
  assert.equal(match('ΛΌΓΟΣ', 'noun').strong, '3056');
  assert.equal(match('λόγος', 'verb').status, 'unmatched');
});

test('accepts explicit spellings and shared sense splits, withholding general form relations', () => {
  const match = makeMatcher(
    [row('G2293', 'θαρρέω', 'G:V', 'G2293G =', 'G2293G'),
      row('G2293', 'θαρρέω', 'G:V', 'G2293H = a Meaning of', 'G2293G'),
      row('G2292', 'θαρσέω', 'G:V', 'G2292 = a Spelling of', 'G2293G'),
      row('G6031', 'θαρρέειν', 'G:V', 'G6031 = a Form of', 'G2293G')],
    [token('θαρρέω', '2293')], { 2293: { t: 1 } },
  );
  assert.equal(match('θαρσέω', 'verb').strong, '2293');
  assert.equal(match('θαρρεώ', 'verb').status, 'unmatched');
  assert.equal(match('θαρρέειν', 'verb').status, 'ambiguous');
});

test('withholds same-POS homographs, unclassified competitors and conflicting extended IDs', () => {
  for (const extra of [
    row('G6555', 'ἀγαπάω', 'G:V'),
    row('G6555', 'ἀγαπάω', ''),
    row('G0025', 'ἀγαπάω', 'G:V', 'G0025G =', 'G0025G'),
    row('G0025', 'φιλέω', 'G:V', 'G0025G =', 'G0025G'),
  ]) {
    const match = makeMatcher(
      [row('G0025', 'ἀγαπάω', 'G:V'), extra],
      [token('ἀγαπάω', '25')], { 25: { t: 1 } },
    );
    assert.equal(match('ἀγαπάω', 'verb').status, 'ambiguous');
  }
});

test('withholds mixed or incomplete MACULA buckets and multiple NT IDs for a spelling family', () => {
  const rows = [row('G2293', 'θαρρέω', 'G:V'),
    row('G2292', 'θαρσέω', 'G:V', 'G2292 = a Spelling of', 'G2293')];
  for (const extra of [token('θαρρέω', '2293', 'noun'), token('θαρρέω', undefined), token('θαρσέω', '2292')]) {
    const count = extra.strong === '2293' ? 2 : 1;
    const match = makeMatcher(rows, [token('θαρρέω', '2293'), extra], { 2293: { t: count }, 2292: { t: 1 } });
    assert.equal(match('θαρρέω', 'verb').status, 'ambiguous');
  }
  const wrongCount = makeMatcher(rows, [token('θαρρέω', '2293')], { 2293: { t: 2 } });
  assert.equal(wrongCount('θαρρέω', 'verb').status, 'ambiguous');
});

test('does not link proper names or LXX vocabulary with no NT occurrences', () => {
  const match = makeMatcher(
    [row('G2264', 'Ἡρώδης', 'N:N-M-P', 'G2264G =', 'G2264G'),
      row('G2264', 'Ἡρώδης', 'N:N-M-P', 'G2264H =', 'G2264H'),
      row('G6352', 'ἀδελφότης', 'G:N')],
    [token('Ἡρώδης', '2264', 'propernoun')], { 2264: { t: 1 } },
  );
  assert.equal(match('Ἡρώδης', 'propernoun').status, 'ambiguous');
  assert.equal(match('ἀδελφότης', 'noun').status, 'unmatched');
});

test('combines explicit inflection buckets with the same MACULA lemma and full counts', () => {
  const rows = [row('G1510', 'εἰμί', 'G:V'),
    row('G2258', 'ἦν', 'G:V', 'G2258 = a Form of', 'G1510'),
    row('G6040', 'ἐμμί', 'G:V', 'G6040 = a Spelling of', 'G1510')];
  const tokens = [token('εἰμί', '1510'), token('εἰμί', '2258', 'verb', 2),
    token('εἰμί', '2258', 'verb', 1, 2)];
  const study = { 1510: { t: 1 }, 2258: { t: 2 } };
  assert.deepEqual(makeMatcher(rows, tokens, study)('εἰμί', 'verb'), {
    status: 'matched', strong: '1510',
    target: ['εἰμί', 'G1510', 3, [[1, 1, 1], [2, 1, 1], [1, 1, 2]], ['1510', '2258']],
  });
  assert.deepEqual(makeMatcher(rows, tokens, study)('ἐμμί', 'verb'), makeMatcher(rows, tokens, study)('εἰμί', 'verb'));
  assert.equal(makeMatcher(rows, tokens, study)('ἦν', 'verb').status, 'ambiguous');
  assert.equal(makeMatcher(rows, [...tokens, token('ἵημι', '2258')], { ...study, 2258: { t: 3 } })('εἰμί', 'verb').status, 'ambiguous');
  assert.equal(makeMatcher(rows, tokens, { ...study, 2258: { t: 3 } })('εἰμί', 'verb').status, 'ambiguous');
});

test('uses an audited spelling and TBESG relationship to admit a suppletive bucket', () => {
  const rows = [row('G3004', 'λέγω', 'G:V'), row('G2036', 'εἶπον', 'G:V')];
  const nt = createNtIndex([token('λέγω', '3004'), token('λέγω', '2036', 'verb', 2)]);
  const study = { 3004: { t: 1 }, 2036: { t: 1 } };
  const review = [{ lemma: 'λέγω', pos: 'verb', forms: { 2036: ['εἶπον', 'G2036', ''] } }];
  assert.equal(createMatcher(parseStepLexicon(rows.join('\n')), nt, study)('λέγω', 'verb').status, 'ambiguous');
  assert.equal(createMatcher(parseStepLexicon(rows.join('\n')), nt, study, review)('λέγω', 'verb').target[2], 2);
  const changed = [rows[0], row('G2036', 'ἔρχομαι', 'G:V')];
  assert.equal(createMatcher(parseStepLexicon(changed.join('\n')), nt, study, review)('λέγω', 'verb').status, 'ambiguous');
});

test('applies audited POS compatibility while keeping actual single-word homographs separate', () => {
  const rows = [row('G2532', 'καί', 'G:CONJ'), row('G1499', 'εἰ καί', 'G:CONJ')];
  const nt = createNtIndex([token('καί', '2532', 'conjunction'), token('καί', '2532', 'adverb')]);
  const review = [{ lemma: 'καί', pos: 'conjunction', alternatePos: ['adverb'] }];
  const study = { 2532: { t: 2 } };
  const match = createMatcher(parseStepLexicon(rows.join('\n')), nt, study, review);
  assert.equal(match('καί', 'conjunction').target[2], 2);
  assert.equal(match('καί', 'adverb').strong, '2532');
  const homograph = [...rows, row('G7999', 'καί', 'G:ADV')];
  assert.equal(createMatcher(parseStepLexicon(homograph.join('\n')), nt, study, review)('καί', 'conjunction').status, 'ambiguous');
});

test('verifies a Greek headword with a Hebrew TBESG cross-reference on its own Greek ID', () => {
  const rows = [row('G1484', 'ἔθνος', 'G:N', 'G1484 = the Greek of', 'H1471G'),
    row('G6001', 'λαός', 'G:N', 'G6001 = the Greek of', 'H1471G')];
  const tokens = [token('ἔθνος', '1484', 'noun'), token('λαός', '6001', 'noun')];
  const study = { 1484: { t: 1 }, 6001: { t: 1 } };
  assert.equal(makeMatcher(rows, tokens, study)('ἔθνος', 'noun').strong, '1484');
  assert.equal(makeMatcher(rows, tokens, study)('λαός', 'noun').strong, '6001');
  assert.equal(makeMatcher(rows, tokens, study)('ἔθνος', 'adjective').status, 'unmatched');
  assert.equal(makeMatcher(rows, [token('ἔθνος', '6001', 'noun')], study)('ἔθνος', 'noun').status, 'ambiguous');
});

test('counts and samples only reviewed tokens in a mixed Strong’s bucket', () => {
  const rows = [row('G3756', 'οὐ', 'G:PRT'), row('G3757', 'οὗ', 'G:ADV')];
  const nt = createNtIndex([
    { ...token('οὐ', '3756', 'adverb'), surface: 'οὐκ', morphology: 'PRT-N' },
    { ...token('οὔ', '3756', 'particle', 2), surface: 'οὔ', morphology: 'PRT-N' },
    { ...token('οὗ', '3756', 'adverb', 3), surface: 'οὗ', morphology: 'ADV' },
  ]);
  const review = {
    lemma: 'οὐ', pos: ['particle', 'adverb'], strong: '3756', unified: 'G3756', aliases: ['οὔ'],
    morphology: '^PRT-N$', surface: '^(οὐκ|οὔ)$', buckets: { 3756: { count: 2 } },
  };
  const match = createMatcher(parseStepLexicon(rows.join('\n')), nt, { 3756: { t: 3 } }, [], [review]);
  assert.deepEqual(match('οὐ', 'particle').target,
    ['οὐ', 'G3756', 2, [[1, 1, 1], [1, 1, 2]], null, true]);
  assert.notEqual(match('οὗ', 'adverb').status, 'matched');
  assert.throws(() => createMatcher(parseStepLexicon(rows.join('\n')), nt, { 3756: { t: 2 } }, [], [review]),
    /Stale reviewed NT occurrences/u);
});

test('links only pinned proper-name tokens when TBESG also lists an unrelated namesake', () => {
  const rows = [
    row('G2495', 'Ἰωνᾶς', 'N:N-M-P', 'G2491K =', 'G2491K'),
    row('G2495', 'Ἰωνᾶς', 'N:N-M-P', 'G2495H = the Greek of', 'H3124'),
  ];
  const base = token('Ἰωνᾶς', '2495', 'propernoun');
  const nt = createNtIndex([
    { ...base, morphology: 'N-GSM', surface: 'Ἰωνᾶ', ref: 'MAT 12:39!21', chapter: 12, verse: 39 },
    { ...base, morphology: 'N-GSM', surface: 'Ἰωνᾶ', ref: 'JHN 1:42!1', bookNum: 4, verse: 42 },
  ]);
  const study = { 2495: { t: 2 } };
  const review = {
    lemma: 'Ἰωνᾶς', pos: ['propernoun'], strong: '2495', unified: 'H3124', greekOf: 'G2495H',
    surface: '^ἰωνᾶ$', morphology: '^N-GSM$', buckets: { 2495: { count: 1, refs: ['MAT 12:39!21'] } },
  };
  const match = createMatcher(parseStepLexicon(rows.join('\n')), nt, study, [], [review]);
  assert.deepEqual(match('Ἰωνᾶς', 'propernoun').target, ['Ἰωνᾶς', 'H3124', 1, [[1, 12, 39]], null, true]);
  assert.throws(() => createMatcher(parseStepLexicon(rows.join('\n')), nt, study, [],
    [{ ...review, greekOf: 'G2491K' }]), /Stale reviewed NT occurrences/u);
});

test('accepts a reviewed indeclinable place name without a TBESG gender', () => {
  const step = parseStepLexicon(row('G2474', 'Ἰσραήλ', 'N:N--L', 'G2474 = the Greek of', 'H3478'));
  const base = { ...token('Ἰσραήλ', '2474', 'propernoun'), morphology: 'N-PRI', surface: 'Ἰσραήλ' };
  const nt = createNtIndex([
    { ...base, chapter: 2, verse: 6, ref: 'MAT 2:6!24' },
    { ...base, pos: 'noun', bookNum: 27, chapter: 21, verse: 12, ref: 'REV 21:12!24' },
  ]);
  const review = {
    lemma: 'Ἰσραήλ', pos: ['propernoun'], strong: '2474', unified: 'H3478', greekOf: 'G2474',
    surface: '^ἰσρα[ήὴ]λ$', morphology: '^N-PRI$', buckets: { 2474: { count: 1, refs: ['MAT 2:6!24'] } },
  };
  const match = createMatcher(step, nt, { 2474: { t: 2 } }, [], [review]);
  assert.deepEqual(match('Ἰσραήλ', 'propernoun').target, ['Ἰσραήλ', 'H3478', 1, [[1, 2, 6]], null, true]);
});
