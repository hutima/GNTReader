import unittest
from swete_align import align


class AlignTests(unittest.TestCase):
    def test_shift_and_diplomatic_text(self):
        a, m = align({"1:1": "λόγος θεοῦ", "1:2": "φῶς κόσμου"},
                     {"A:1": "ΛΟΓΟΣ θεοῦ·", "A:2": "φῶς κόσμου"})
        self.assertEqual(m, {"1:1": "A:1", "1:2": "A:2"})
        self.assertEqual(a["1:1"], "ΛΟΓΟΣ θεοῦ·")

    def test_duplicates_and_crossings(self):
        self.assertEqual(align({"1": "α", "2": "β"}, {"x": "β", "y": "α"}), ({}, {}))
        self.assertEqual(align({"1": "α", "2": "α"}, {"x": "α"}), ({}, {}))
        self.assertEqual(align({"1": "α"}, {"x": "α", "y": "α"}), ({}, {}))

    def test_split_withheld(self):
        self.assertEqual(align({"1": "α β γ δ ε ζ"}, {"x": "α β γ", "y": "δ ε ζ"}), ({}, {}))


if __name__ == "__main__":
    unittest.main()
