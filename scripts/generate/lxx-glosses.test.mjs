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
