"""Run with python3 -B -m unittest test_swete_verify."""
import copy
import json
from pathlib import Path
import tempfile
import unittest

import swete_verify as v


class VerifyTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.directory = Path(self.tmp.name)
        self.text = 'θεός λέγει'
        self.fp = v.fingerprint(self.text)
        self.words = [
            dict(verseKey='1:1', chunkIdx=0, surface='θεός', after='',
                 lemma='θεός', pos='noun', parsing='nom sg'),
            dict(verseKey='1:1', chunkIdx=1, surface='λέγει', after='',
                 lemma='λέγω', pos='verb', parsing='pres'),
        ]
        self.ex = dict(work='010', verses={'1:1': dict(fingerprint=self.fp, chunkCount=2)},
                       paragraphs=[dict(sentences=[dict(id=1, words=self.words)])])
        self.morph = dict(work='010', textRevision='r',
                          entries=[['θεός', 'nom sg', 'noun', 'high'],
                                   ['λέγω', 'pres', 'verb', 'high']],
                          verses={'1:1': [self.fp, [1, 2]]})
        self.syntax = dict(work='010', version=1, textRevision='r',
                           rules=['S-V'], clauses=[1],
                           verses={'1:1': [self.fp, [1, 1, 1, 2]]})
        self.source = dict(work='010', revision='r', original={'1:1': self.text})
        self.gloss = {'noun|θεόσ': 'God', 'verb|λέγω': 'say'}
        self.chunk = self.directory / '010_b0000.json'
        self.write_chunk([dict(id=1, tags='1s 1v')])

    def write_chunk(self, rows):
        self.chunk.write_text(json.dumps(dict(work='010', batchId='010_b0000',
                                              sentences=rows)), encoding='utf-8')

    def check(self):
        return v.verify(self.ex, self.morph, self.syntax, self.directory,
                        '010', self.gloss, self.source)

    def test_valid(self):
        errors, counts = self.check()
        self.assertFalse(errors)
        self.assertEqual(counts['dictionary_gloss'], 2)
        self.assertEqual(counts['roled'], 2)
        self.assertEqual(v.fingerprint(''), '811c9dc5')

    def test_stale_source_and_compilation(self):
        self.source['original']['1:1'] += '!'
        self.syntax['verses']['1:1'][1][3] = 1
        errors, _ = self.check()
        self.assertTrue(errors['source_fingerprint'])
        self.assertTrue(errors['compiled_verse_pairs_or_fingerprint'])

    def test_morph_and_positions(self):
        self.words[1]['chunkIdx'] = 0
        self.morph['entries'][0][1] = 'acc'
        errors, _ = self.check()
        self.assertTrue(errors['duplicate_word_position'])
        self.assertTrue(errors['word_order'])
        self.assertTrue(errors['morph_word_mismatch'])
        self.assertTrue(errors['annotated_position_missing'])

    def test_tags(self):
        self.write_chunk([dict(id=1, tags='1bad'), dict(id=1, tags='1s 1v')])
        errors, _ = self.check()
        for name in ('tag_length', 'invalid_role', 'duplicate_or_unknown_tag_id'):
            self.assertTrue(errors[name])

    def test_prior_exact_and_changed(self):
        old = copy.deepcopy(self.ex)
        errors, counts = v.compare_prior(old, self.ex, self.directory, self.directory, '010')
        self.assertFalse(errors)
        self.assertEqual(counts['reusable_sentences'], 1)
        self.words[0]['surface'] = 'θεοῦ'
        errors, counts = v.compare_prior(old, self.ex, self.directory, self.directory, '010')
        self.assertFalse(errors)
        self.assertEqual(counts['changed_or_ambiguous_sentences'], 1)

    def test_missing_inputs_and_gloss(self):
        self.gloss.clear()
        _, counts = self.check()
        self.assertEqual(counts['gloss_unavailable'], 2)
        self.chunk.unlink()
        errors, _ = self.check()
        self.assertTrue(errors['missing_chunks'])
        self.assertEqual(errors['missing_tag_ids'], 1)


if __name__ == '__main__':
    unittest.main()
