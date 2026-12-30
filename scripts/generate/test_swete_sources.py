import tempfile
import unittest
from pathlib import Path
from swete_sources import parse, load


class SourceTests(unittest.TestCase):
    def test_labels_and_duplicates(self):
        verses, issues = parse(
            "56.4.14a λόγος\n56.4.14 λόγος β\n56.4.15-17 κείμενον\n"
            "56.4.16 α\n56.4.16 β\n56.4.16 γ\n57.4.1 ξ\n56.A.1 α\n", "056")
        self.assertEqual(verses, {"4:14a": "λόγος", "4:14": "λόγος β", "A:1": "α"})
        self.assertEqual(issues, {"range": 1, "duplicate": 2, "unparsed": 1})

    def test_missing_pin_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(FileNotFoundError):
                load(Path(directory))

    def test_bad_pin_fails(self):
        from swete_sources import CACHE, PINNED
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory) / CACHE
            folder.mkdir(parents=True)
            (folder / next(iter(PINNED))).write_text("changed")
            with self.assertRaises(ValueError):
                load(Path(directory))


if __name__ == "__main__":
    unittest.main()
