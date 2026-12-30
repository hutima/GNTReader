"""Portable regressions; set SWETE_REPO to also check the local pinned cache."""
import copy
import json
import os
from pathlib import Path
import tempfile
import unittest

import swete_sources as sources
from swete_compare import compare, apply_candidates
from swete_retag import rebuild, fingerprint


# Independently transcribed test excerpt from reader Swete and Jasinski DONE.
RUTH_BASE = ('καὶ ὄνομα τῷ ἀνδρὶ Ἀβειμέλεχ, καὶ ὄνομα τοῖς δυσὶν υἱοῖς αὐτοῦ '
             'Μααλὼν καὶ ών, Ἐφραθαῖοι ἐκ Βαιθλέεμ τῆς Ἰούδα· καὶ ἥλθοσαν '
             'εἰς ἀγρὸν καὶ ἦσαν ἐκεῖ.')
RUTH_WITNESS = ('καὶ ὄνομα τῷ ἀνδρὶ Ἀβειμέλεχ, καὶ ὄνομα τοῖς δυσὶν υἱοῖς αὐτοῦ '
                'Μααλὼν καὶ Κελαιών, Ἐφραθαῖοι ἐκ Βαιθλέεμ τῆς Ἰούδα· καὶ ἤλθοσαν '
                'εἰς ἀγρὸν Μωὰβ καὶ ἦσαν ἐκεῖ.')


class SourceCompareTests(unittest.TestCase):
    def test_ruth_independent(self):
        base = {'1:2': RUTH_BASE}
        witness = {'1:2': RUTH_WITNESS}
        edits = compare('010', base, witness)
        self.assertEqual(len(edits), 3)
        self.assertTrue(any('Μωὰβ' in e['after'] and not e['before'] for e in edits))
        self.assertEqual(apply_candidates(base, edits), witness)
        for e in edits:
            self.assertTrue(all(isinstance(e[k], str) for k in
                                ('verse', 'kind', 'before', 'after', 'confidence')))

    def test_psalms_and_prophets(self):
        # Psalm numbering requires a crosswalk; same labels are not proof.
        self.assertNotIn('027', sources.SAFE)
        self.assertIn('036', sources.SAFE)
        for work, key in [('027', '1:1'), ('036', '1:2'), ('039', '1:1')]:
            a, b = {key: 'ΛΟΓΟΣ Κυρίου'}, {key: 'ΛΟΓΟΣ Κυρίου Μωὰβ'}
            self.assertEqual(apply_candidates(a, compare(work, a, b)), b)

    def test_existing_ocr_decisions(self):
        # Examples from the reviewed 001 corrections file.
        for before, after in [('ἑ μοῦ', 'ἐμοῦ'), ('καἰ', 'καὶ'), ('κοὶ', 'καὶ')]:
            with self.subTest(before=before):
                base = {'1:1': before}
                edits = compare('001', base, {'1:1': after})
                self.assertEqual(apply_candidates(base, edits)['1:1'], after)
        with self.assertRaises(ValueError):
            apply_candidates({'1:1': 'καὶ'}, compare('001', {'1:1': 'καἰ'}, {'1:1': 'καὶ'}))

    def test_source_parser_withholds_duplicates_ranges(self):
        verses, issues = sources.parse('10.1.1 α\n10.1.1 β\n10.1.2-3 γ\n10.1.4 δ\nwrong', '010')
        self.assertEqual(verses, {'1:4': 'δ'})
        self.assertEqual(dict(issues), {'duplicate': 1, 'range': 1, 'unparsed': 1})

    @unittest.skipUnless(os.environ.get('SWETE_REPO'), 'local pinned cache not requested')
    def test_pinned_cache(self):
        data = sources.load(Path(os.environ['SWETE_REPO']))
        self.assertIn('Μωὰβ', data['010']['1:2'])
        self.assertIn('1:2', data['036'])
        self.assertNotIn('027', data)
        self.assertTrue(all(isinstance(v, str) for verses in data.values() for v in verses.values()))


def extraction(words, sid=1):
    return {'work': '010', 'paragraphs': [{'sentences': [{'id': sid, 'words': words}]}]}


def word(surface='λόγος', **changes):
    return dict(dict(verseKey='1:2', chunkIdx=0, surface=surface, after=' ',
                     lemma='λόγος', pos='noun', parsing='N-NSM'), **changes)


def chunk():
    return [{'work': '010', 'sentences': [{'id': 1, 'tags': '1s', 'ocr': []}]}]


class RetagTests(unittest.TestCase):
    def test_exact_reuse_and_pilot(self):
        old = extraction([word()])
        new = extraction([word()], 9)
        rows, pending = rebuild(old, new, chunk(), {}, [1])
        self.assertEqual(pending, [])
        self.assertEqual(rows, [{'id': 9, 'tags': '1s', 'ocr': []}])

    def test_every_word_field_and_boundaries(self):
        old = extraction([word()])
        for changed in [word('λόγου'), word(lemma='ἄλλος'), word(parsing='other'),
                        word(chunkIdx=1), word(verseKey='1:3'), word(after='.')]:
            new = extraction([changed])
            self.assertEqual(rebuild(old, new, chunk(), {})[1], [1])
            with self.assertRaises(ValueError):
                rebuild(old, new, chunk(), {}, [1])
            rows, pending = rebuild(old, new, chunk(), {1: {'id': 1, 'tags': '1v', 'wordFingerprint': fingerprint(new['paragraphs'][0]['sentences'][0])}})
            self.assertFalse(pending)
            self.assertEqual(rows[0]['tags'], '1v')
        self.assertEqual(rebuild(old, extraction([word(), word('καὶ')]), chunk(), {})[1], [1])

    def test_invalid_rows_and_incomplete_chunks(self):
        old = extraction([word()])
        for row in [{'id': 1, 'tags': 'bad'}, {'id': 1, 'tags': '1s 2v'}]:
            with self.assertRaises(ValueError):
                rebuild(old, old, chunk(), {1: row})
        with self.assertRaises(ValueError):
            rebuild(old, old, chunk(), {1: {'id': 1, 'tags': '1s', 'wordFingerprint': 'stale'}})
        with self.assertRaises(ValueError):
            rebuild(old, old, [], {})
        with self.assertRaises(ValueError):
            rebuild(old, old, chunk() * 2, {})


if __name__ == '__main__':
    unittest.main()
