import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildLexicon, chooseGloss, generateBook } from './lxx-glosses.mjs';
const row = (e, d, u, lemma, pos, gloss) => [e, d, u, lemma, '', pos, gloss].join('\t');
test('accented lemma, POS, and homograph ambiguity are checked', () => {
  const index = buildLexicon([
    row('G0001','G0001 =','G0001','ἀρχή','G:N-F','beginning'),
    row('G0002','G0002 =','G0002','ἀρχή','G:V','rule'),
    row('G0003','G0003 =','G0003','ἄρχη','G:N-F','other'),
    row('G0004','G0004 =','G0004','λόγος','G:N-M','word'),
    row('G0005','G0005 =','G0005','λόγος','G:N-M','other'),
    row('G0006','G0006 =','G0006','θεός','G:N-M','God'),
    row('G0007','G0007 =','G0007','θεός','','unknown'),
    row('G0008','G0008G =','G0008G','ποιέω','G:V','to do/make: do'),
    row('G0008','G0008H = a Meaning of','G0008G','ποιέω','G:V','to do/make: make'),
  ].join('\n'));
  assert.equal(chooseGloss(index,'ἀρχή','noun'),'beginning');
  assert.equal(chooseGloss(index,'ἀρχή','verb'),'rule');
  assert.equal(chooseGloss(index,'αρχη','noun'),undefined);
  assert.equal(chooseGloss(index,'λόγος','noun'),undefined);
  assert.equal(chooseGloss(index,'θεός','noun'),undefined);
  assert.equal(chooseGloss(index,'ποιέω','participle'),'to do/make');
  const result = generateBook(index, {
    entries: [['ἀρχή','','noun','high'],['ἀρχή','','noun','low'],['λόγος','','noun','high']],
    verses: {'1:1':['hash',[1,2,0,3,1]]},
  });
  assert.equal(result.aligned,4);
  assert.equal(result.glossed,2);
  assert.deepEqual(Object.values(result.glossary),['beginning']);
});

test('fills reviewed gaps and resolves explicit TBESG sense and proper-name classes', () => {
  const index = buildLexicon([
    row('G3004', 'G3004G =', 'G3004G', 'λέγω', 'G:V', 'to say'),
    row('G3004', 'G3004H = a Meaning of', 'G3004G', 'λέγω', 'G:V', 'to say: call'),
    row('G4690', 'G4690G =', 'G4690G', 'σπέρμα', 'G:N-N', 'seed: offspring'),
    row('G4690', 'G4690H = a Meaning of', 'G4690G', 'σπέρμα', 'G:N-N', 'seed(s)'),
    row('G0897', 'G0897 = the Greek of', 'H0894', 'Βαβυλών', 'N:N-F-L', 'Babylon'),
    row('G2033', 'G2033 =', 'G2033', 'ἑπτά', 'G:A-NUI', 'seven'),
  ].join('\n'));
  assert.equal(chooseGloss(index, 'λέγω', 'verb'), 'to say');
  assert.equal(chooseGloss(index, 'σπέρμα', 'noun'), 'seed');
  assert.equal(chooseGloss(index, 'Βαβυλών', 'noun'), undefined);
  assert.equal(chooseGloss(index, 'Βαβυλών', 'propernoun'), 'Babylon');
  assert.equal(chooseGloss(index, 'ἑπτά', 'numeral'), 'seven');
  const result = generateBook(index, {
    entries: [['πορεύομαι', '', 'verb', 'high'], ['πορεύομαι', '', 'verb', 'low']],
    verses: { '1:1': ['hash', [1, 2]] },
  }, { 'verb|πορεύομαι': 'to go' });
  assert.equal(result.glossed, 1);
  assert.equal(result.glossary['verb|πορεύομαι'], 'to go');
});
