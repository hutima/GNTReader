import unittest

from swete_gaps import analyze, classify_gap, words


def gap(left, right, anchored=True):
    return dict(reader=list(left), witness=list(right), reader_text=left,
                witness_text=right, left_anchor=["a", "a"] if anchored else None,
                right_anchor=["z", "z"] if anchored else None)


class GapTests(unittest.TestCase):
    def test_normalization(self):
        self.assertEqual(words("Ἐν ἀρχή, λόγος"), words("εν αρχη λογος"))

    def test_split(self):
        events = classify_gap(gap({"1": "alpha beta gamma delta epsilon zeta"},
                                  {"a": "alpha beta gamma", "b": "delta epsilon zeta"}))
        self.assertEqual([e["kind"] for e in events], ["split_merge"])

    def test_merge(self):
        events = classify_gap(gap({"1": "alpha beta gamma", "2": "delta epsilon zeta"},
                                  {"a": "alpha beta gamma delta epsilon zeta"}))
        self.assertEqual([e["kind"] for e in events], ["split_merge"])

    def test_missing_requires_two_anchors(self):
        self.assertEqual(classify_gap(gap({}, {"a": "alpha beta"}))[0]["kind"],
                         "missing_reader_candidate")
        self.assertEqual(classify_gap(gap({}, {"a": "alpha beta"}, False))[0]["kind"],
                         "unresolved")

    def test_duplicate_quarantine(self):
        g = gap({"1": "alpha beta gamma delta"}, {"a": "alpha beta gamma delta"})
        self.assertEqual(classify_gap(g, {"1"})[0]["kind"], "duplicate_quarantine")

    def test_repeated_witness(self):
        g = gap({}, {"a": "alpha beta", "b": "alpha beta"})
        report = dict(duplicates={}, sources={"wong": dict(verses={}, gaps=[g])})
        self.assertEqual(analyze(report)["wong"][0]["kind"], "duplicate_quarantine")

    def test_ambiguous_alignment(self):
        g = gap({"1": "alpha beta gamma delta"},
                {"a": "alpha beta gamma delta", "b": "alpha beta gamma delta"})
        self.assertFalse(any(e["kind"] == "aligned_window" for e in classify_gap(g)))


if __name__ == "__main__":
    unittest.main()
