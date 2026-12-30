import json
from pathlib import Path
import tempfile
import unittest
from types import SimpleNamespace
import swete_audit as audit


def identity(base, witness):
    return ({k: witness[k] for k in base if k in witness},
            {k: k for k in base if k in witness})


class AuditTests(unittest.TestCase):
    def test_normalization(self):
        self.assertEqual(audit.key("᾿α"), audit.key("ἀ"))
        self.assertEqual(audit.key("῾α"), audit.key("ἁ"))
        self.assertEqual(audit.edits("α\u0313", "ἀ")[0]["kind"], "typography")
        self.assertEqual(audit.edits("λόγος·", "λόγος;")[0]["kind"], "typography")
        self.assertEqual(audit.edits("ὁ λόγος καί", "ὁ καί")[0]["kind"], "omission")
        self.assertEqual(audit.edits("ὁ καί", "ὁ λόγος καί")[0]["kind"], "insertion")

    def test_gaps_both_orders(self):
        base = dict.fromkeys(["a", "b", "c", "d"])
        witness = dict.fromkeys(["x", "y", "z", "q"])
        gaps = audit.gaps(base, witness, {"a": "x", "d": "q"})
        self.assertEqual(gaps[0]["reader"], ["b", "c"])
        self.assertEqual(gaps[0]["witness"], ["y", "z"])
        self.assertTrue(audit.gaps(base, witness, {"a": "x", "b": "q"})[0]["possible_missing_reader"])
        with self.assertRaises(ValueError):
            audit.gaps(base, witness, {"a": "q", "d": "x"})

    def test_consensus_and_protection(self):
        export = dict(work="001", base={"1:1": "ὁ λόγος καί", "1:2": "ὁ λόγος καί",
                                      "1:3": "ὁ λόγος καί"},
                      duplicates={"1:3": []}, protectedVerses=["1:2"])
        w = dict.fromkeys(export["base"], "ὁ καί")
        r = audit.analyze(export, {"j": w, "w": w}, identity, {"j": True, "w": True})
        self.assertEqual([p["verse"] for p in r["proposals"]], ["1:1"])
        self.assertEqual(r["proposals"][0]["kind"], "omission")
        self.assertEqual(r["proposals"][0]["context"], export["base"]["1:1"])
        self.assertNotIn("1:3", r["sources"]["j"]["mapping"])
        self.assertEqual(r["summary"]["protected"], 1)

    def test_disagreement_and_eligibility(self):
        e = dict(work="001", base={"1": "ὁ λόγος καί"})
        w = {"1": "ὁ καί"}
        for other, eligible in (({"1": "ὁ νόμος καί"}, True), (w, False)):
            r = audit.analyze(e, {"j": w, "w": other}, identity, {"j": True, "w": eligible})
            self.assertFalse(r["proposals"])

    def test_run_deterministic(self):
        with tempfile.TemporaryDirectory(dir=".") as temp:
            root = Path(temp)
            folder = root / ".generate-cache/lxx-syntax/swete"
            folder.mkdir(parents=True)
            for n in range(57):
                work = f"{n:03}"
                (folder / (work + ".json")).write_text(json.dumps(dict(work=work, base={"1": "λόγος"})))
            sources = SimpleNamespace(_read=lambda root: {"001": ({"1": "νόμος"}, {})}, SAFE={"001"})
            inventory = SimpleNamespace(load=lambda root: {"001": {"1": "νόμος"}})
            align = SimpleNamespace(align=identity)
            out = root / "out"
            audit.run(root, out, sources, inventory, align)
            first = (out / "001.json").read_bytes()
            audit.run(root, out, sources, inventory, align)
            self.assertEqual(first, (out / "001.json").read_bytes())
            self.assertEqual(len(json.loads(first)["proposals"]), 1)


if __name__ == "__main__":
    unittest.main()
