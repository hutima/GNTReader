import json
import os
from pathlib import Path
import tempfile
import unittest

import swete_inventory as inventory
from swete_wong import _witness


class InventoryTests(unittest.TestCase):
    def test_crosswalk(self):
        self.assertEqual(len(inventory.WORKS), 57)
        for a, b in (("021", "022"), ("054", "055"), ("056", "057"), ("058", "059")):
            self.assertNotEqual(inventory.CROSSWALK[a], inventory.CROSSWALK[b])

    def test_diagnostic_labels(self):
        self.assertEqual(inventory._reader_label("018", "Neh", "2:3"), "12:3")
        self.assertEqual(inventory._reader_label("052", "Epj", "1:3"), "3")
        self.assertEqual(inventory._reader_label("010", "Rut", "1:2"), "1:2")

    def test_missing_exports_fail(self):
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(ValueError, "inventory"):
                list(inventory._exports(Path(directory)))

    @unittest.skipUnless(os.environ.get("GNTREADER_ROOT"), "local cache not specified")
    def test_actual_inventory(self):
        root = Path(os.environ["GNTREADER_ROOT"])
        witness, ambiguous = _witness(root)
        result, report = inventory.inspect(root)
        self.assertEqual(tuple(result), inventory.WORKS)
        self.assertTrue(all(result.values()))
        self.assertEqual(sum(map(len, result.values())), 29578)
        for work, verses in result.items():
            books = inventory.CROSSWALK[work].split("+")
            expected = [(f"{book}.{label}", text)
                        for (book, label), text in witness.items()
                        if book in books and f"{book}.{label}" not in ambiguous]
            self.assertEqual(list(verses.items()), expected, work)
            self.assertTrue(all(score >= .65 for _, score in report[work]["agreement"].values()))
        # Protected reader corrections remain available for comparison.
        self.assertIn("Rut.1:2", result["010"])
        # A witness label need not occur in the reader export.
        base = json.loads((root / inventory.CACHE / "swete/019.json").read_text())["base"]
        self.assertTrue(any(label.split(".", 1)[1] not in base for label in result["019"]))
        self.assertIn("Ezr.1:1", result["018"])
        self.assertIn("Neh.1:1", result["018"])
        self.assertIn("Epj.1:1", result["052"])


if __name__ == "__main__":
    unittest.main()
