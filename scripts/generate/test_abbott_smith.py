"""Run: python3 scripts/generate/test_abbott_smith.py"""

import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("abbott", Path(__file__).with_name("abbott-smith.py"))
abbott = importlib.util.module_from_spec(spec)
spec.loader.exec_module(abbott)

LIMITS = {"1Cor": (7, {12: 31})}
KEY = "λόγος|G3056"


def build(entry, fixes=()):
    return abbott.build({KEY: entry}, list(fixes), LIMITS)


class AbbottSmithTest(unittest.TestCase):
    def test_compacts_and_drops_original_wording(self):
        entry = [{"n": "1", "g": [["word", "label"]], "r": ["1Cor.12.8"], "o": [[0, "old"]], "s": [{"d": "x", "x": 1}]}]
        self.assertEqual(
            build(entry)[KEY],
            [{"n": "1", "g": [["word", "label"]], "r": [7012008], "s": [{"d": "x", "x": 1}]}],
        )

    def test_shared_entry(self):
        data = abbott.build({KEY: [{"d": "a"}], "λόγος|G1": KEY}, [], LIMITS)
        self.assertEqual(data["λόγος|G1"], KEY)

    def test_leaves_out_the_words_without_senses(self):
        data = abbott.build({KEY: [{"d": "a"}], "Φοίβη|G5402": [{"d": "b"}]}, [], LIMITS)
        self.assertEqual(list(data), [KEY])

    def test_faults(self):
        for entry in (
            [], [{}], [{"n": "1"}], [{"d": " "}], [{"g": []}], [{"g": [["a", "b", "c"]]}], [{"q": 1, "d": "a"}],
            [{"r": ["1Cor.12.32"]}], [{"r": ["1Cor.13.1"]}], [{"r": ["Nope.1.1"]}], [{"r": ["1Cor.12"]}],
            [{"d": "a", "x": 2}], [{"s": [{}]}], "λόγος|G9",
        ):
            with self.subTest(entry=entry), self.assertRaises(abbott.Fault):
                build(entry)
        with self.assertRaises(abbott.Fault):
            build([{"d": "a"}], [("f.json", {"other|G1": [{"d": "b"}]})])

    def test_later_fix_files_win_and_a_fault_writes_nothing(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            for sub in ("public/bsb-interlinear", "public/wordstudy", "src/io", "fixes"):
                (root / sub).mkdir(parents=True)
            for pair in abbott.BOOKS.split():
                (root / f"public/bsb-interlinear/{pair.split(':')[1]}.json").write_text('{"chapters":{"1":{"5":[]}}}')
            (root / "entries.json").write_text(json.dumps({KEY: [{"d": "first"}]}))
            (root / "fixes/b.json").write_text(json.dumps({KEY: [{"d": "b"}]}))
            (root / "fixes/a.json").write_text(json.dumps({KEY: [{"d": "a"}]}))
            out = root / "public/wordstudy/abbott-smith.json"
            abbott.run(root / "entries.json", root / "fixes", root)
            self.assertEqual(json.loads(out.read_text())[KEY], [{"d": "b"}])
            (root / "fixes/c.json").write_text(json.dumps({KEY: [{"r": ["Matt.2.1"]}]}))
            out.unlink()
            with self.assertRaises(abbott.Fault):
                abbott.run(root / "entries.json", root / "fixes", root)
            self.assertFalse(out.exists())


if __name__ == "__main__":
    unittest.main()
