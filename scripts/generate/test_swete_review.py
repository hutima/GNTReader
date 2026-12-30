import unittest

from swete_review import pairs, validate


class ReviewTests(unittest.TestCase):
    def run_review(self, base, changes, witness):
        return validate({"base": {"1:1": base}}, {"1:1": changes},
                        {"1:1": witness}, {"1:1": witness})

    def test_sequential(self):
        result = self.run_review("a bad c", [["bad", "worse"], ["worse", "good"]], "a good c")
        self.assertEqual([r["status"] for r in result["candidates"]], ["review", "review"])
        result = self.run_review("a bad c", [["bad", "good"], ["good", "great"]], "a great c")
        self.assertEqual(result["candidates"][1]["status"], "review")
        self.assertTrue(result["candidates"][1]["prior_disputed_pair"])

    def test_unique_supported(self):
        result = self.run_review("a bad c", ["bad", "good"], "a good c")
        self.assertEqual(result["candidates"][0]["status"], "validated")

    def test_ambiguous_stale_and_present(self):
        for base, status in [("bad bad", "ambiguous"), ("other", "stale"), ("good", "already_present")]:
            self.assertEqual(self.run_review(base, ["bad", "good"], "good")["candidates"][0]["status"], status)

    def test_disagreement_and_omission(self):
        result = self.run_review("a bad c", ["bad", "good"], "a good extra c")
        self.assertEqual(result["candidates"][0]["status"], "review")
        self.assertEqual(len(result["residual_insertions"]), 2)

    def test_invalid_pairs(self):
        with self.assertRaises(ValueError):
            pairs(["one"])


if __name__ == "__main__":
    unittest.main()
