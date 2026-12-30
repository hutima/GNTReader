import unittest
from swete_compare import compare, apply_candidates


class CompareTests(unittest.TestCase):
    def diff(self, a, b):
        return compare('099', {'1:1': a}, {'1:1': b})

    def test_roundtrip(self):
        for a, b in [('ἐν ἀρχῇ', 'ἐν ἀρχῇ Μωὰβ'), ('α β γ', 'δ β ζ'),
                     ('καὶ καὶ λόγος', 'καὶ λόγος'), ('θεος', 'θε ος'),
                     ('θε ος', 'θεος'), ('λογος', 'λόγος'), ('αβ', 'α�'),
                     ('α β', 'α  β'), ('', 'λόγος'), ('λόγος', '')]:
            with self.subTest(a=a, b=b):
                edits = self.diff(a, b)
                self.assertEqual(apply_candidates({'1:1': a}, edits), {'1:1': b})

    def test_kinds(self):
        for a, b, kind in [('λογος', 'λόγος', 'accent_breathing'),
                           ('θεος', 'θε ος', 'split'), ('θε ος', 'θεος', 'join'),
                           ('α β', 'α  β', 'typography'), ('αβ', 'α�', 'damaged'),
                           ('καὶ καὶ λόγος', 'καὶ λόγος', 'duplication')]:
            self.assertEqual(self.diff(a, b)[0]['kind'], kind)

    def test_missing_verses(self):
        edits = compare('001', {'1:2': 'α'}, {'1:10': 'β'})
        self.assertEqual([e['kind'] for e in edits], ['missing_verse', 'added_verse'])
        self.assertEqual(apply_candidates({'1:2': 'α'}, edits), {'1:2': 'α'})

    def test_stale_and_verified(self):
        edits = self.diff('α β γ', 'δ β ζ')
        with self.assertRaises(ValueError):
            apply_candidates({'1:1': 'α β χ'}, edits)
        with self.assertRaises(ValueError):
            apply_candidates({'1:1': 'α β γ'}, edits, [('1:1', 0, '', 'α')])
        self.assertEqual(apply_candidates({'1:1': 'α β γ'}, edits,
                         [('1:1', 2, '', 'β')])['1:1'], 'δ β ζ')


if __name__ == '__main__':
    unittest.main()
