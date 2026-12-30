import json
import os
from pathlib import Path
import sys
import unittest

from swete_repairs import keys, plan


def replay(export, pairs):
    result = dict(export["base"])
    for verse, edits in pairs.items():
        for before, after in edits:
            if result[verse].count(before) != 1:
                raise AssertionError("Nonunique preimage")
            result[verse] = result[verse].replace(before, after, 1)
    return result


class RepairTests(unittest.TestCase):
    def test_sequential_prior_and_residual(self):
        export = {"base": {"1:1": "Λόγος παλαιός καὶ κακὸς τέλος παλαιόν."}}
        witness = {"1:1": "Λόγος νέος καὶ καλὸς τέλος νέον."}
        prior = {"1:1": [["παλαιός", "νέος"], ["κακὸς", "καλὸς"]]}
        pairs, unresolved = plan(export, witness, witness, prior)
        self.assertEqual(replay(export, pairs), witness)
        self.assertEqual(len(pairs["1:1"]), 3)
        self.assertFalse(unresolved)

    def test_omission_and_typography(self):
        export = {"base": {"1:1": "Λόγος καὶ τέλος·"}}
        j = {"1:1": "Λόγος μέγας καὶ τέλος."}
        w = {"1:1": "Λόγος μέγας καὶ τέλος."}
        pairs, unresolved = plan(export, j, w, {})
        self.assertEqual(replay(export, pairs)["1:1"], "Λόγος μέγας καὶ τέλος·")
        self.assertFalse(unresolved)

    def test_disagreement_and_duplicates(self):
        export = {"base": {"1:1": "Λόγος κακός τέλος.", "1:2": "Λόγος κακός τέλος."},
                  "duplicates": {"1:2": True}}
        j = {"1:1": "Λόγος καλός τέλος.", "1:2": "Λόγος καλός τέλος."}
        w = {"1:1": "Λόγος νέος τέλος.", "1:2": j["1:2"]}
        pairs, unresolved = plan(export, j, w, {})
        self.assertFalse(pairs)
        self.assertEqual({r["verse"] for r in unresolved}, {"1:1", "1:2"})

    def test_protected_and_rejected_prior(self):
        export = {"base": {"1:1": "Λόγος κακός τέλος."}, "protectedVerses": ["1:1"]}
        j = {"1:1": "Λόγος καλός τέλος."}
        pairs, unresolved = plan(export, j, j, {"corrections": {}, "rejected": ["review"]})
        self.assertFalse(pairs)
        self.assertIn("protected_verse", [r["reason"] for r in unresolved])
        self.assertIn("previously_rejected", [r["reason"] for r in unresolved])

    def test_prior_unique_whole_words(self):
        export = {"base": {"1:1": "ὡς ταλαιπαωρία ἐκ ταλαιπαωρίας τέλος."}}
        j = {"1:1": "ὡς ταλαιπωρία ἐκ ταλαιπωρίας τέλος."}
        prior = {"1:1": [["ταλαιπαωρία", "ταλαιπωρία"],
                          ["ταλαιπαωρίας", "ταλαιπωρίας"]]}
        pairs, unresolved = plan(export, j, j, prior)
        self.assertEqual(replay(export, pairs), j)
        self.assertEqual(len(pairs["1:1"]), 2)
        self.assertFalse(unresolved)

    def test_verified_words_survive_other_repairs(self):
        export = {"base": {"1:1": "Λόγος νέος κακὸς τέλος."},
                  "original": {"1:1": "Λόγος παλαιός κακὸς τέλος."},
                  "protectedVerses": ["1:1"]}
        j = {"1:1": "Λόγος ἄλλος καλὸς τέλος."}
        pairs, unresolved = plan(export, j, j, {})
        self.assertEqual(replay(export, pairs)["1:1"], "Λόγος νέος καλὸς τέλος.")
        self.assertIn("protected_verse", [r["reason"] for r in unresolved])


@unittest.skipUnless(os.environ.get("SWETE_REPO"), "requires local pinned Swete exports")
class RealTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = Path(os.environ["SWETE_REPO"])
        sys.path.append(str(cls.root / "scripts/generate"))
        import swete_sources
        import swete_wong
        cls.j = swete_sources.load(cls.root)
        cls.w, _ = swete_wong.inspect(cls.root)

    def run_book(self, work):
        cache = self.root / ".generate-cache/lxx-syntax"
        export = json.loads((cache / "swete" / (work + ".json")).read_text())
        path = cache / "ocr-review" / (work + "-corrections.json")
        backup = cache / "swete-backup" / work
        saved = backup / ".generate-cache/lxx-syntax/swete" / (work + ".json")
        if saved.exists():
            export = json.loads(saved.read_text())
            path = backup / ".generate-cache/lxx-syntax/ocr-review" / path.name
        elif export["protectedVerses"]:
            self.skipTest("Pre-repair fixture unavailable")
        prior = json.loads(path.read_text()) if path.exists() else {}
        pairs, unresolved = plan(export, self.j[work], self.w[work], prior)
        result = replay(export, pairs)
        again, _ = plan(dict(export, base=result), self.j[work], self.w[work], prior)
        self.assertFalse(again)
        return pairs, unresolved, result

    def test_joel(self):
        pairs, unresolved, result = self.run_book("039")
        text = result["1:15"]
        self.assertIn("ὡς ταλαιπωρία ἐκ ταλαιπωρίας", text)
        self.assertTrue(any("ταλαιπαωρία" in before for before, _ in pairs["1:15"]))
        self.assertTrue(any("ταλαιπαωρίας" in before for before, _ in pairs["1:15"]))
        self.assertGreater(sum(map(len, pairs.values())), 38)
        self.assertTrue(unresolved)

    def test_obadiah(self):
        pairs, unresolved, result = self.run_book("040")
        self.assertTrue(pairs)
        for verse in pairs:
            self.assertEqual(keys(result[verse]), keys(self.j["040"][verse]))
        self.assertFalse(unresolved)


if __name__ == "__main__":
    unittest.main()
