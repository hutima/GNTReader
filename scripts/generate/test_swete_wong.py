"""Run with GNTREADER_ROOT pointing to the read-only repository."""
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import unicodedata

import swete_wong as wong


class WongTests(unittest.TestCase):
    def test_rows_reject_invalid_ids(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "words"
            path.write_text("bad\tword\n", encoding="utf-8")
            with self.assertRaises(ValueError):
                list(wong._rows(path))

    def test_revision_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory) / wong.CACHE / "wong/.git"
            folder.mkdir(parents=True)
            (folder / "HEAD").write_text("wrong")
            with self.assertRaisesRegex(ValueError, "revision"):
                wong.load(directory)

    @unittest.skipUnless(os.environ.get("GNTREADER_ROOT"), "local cache not specified")
    def test_local_cache(self):
        root = Path(os.environ["GNTREADER_ROOT"])
        verses, report = wong.inspect(root)
        self.assertEqual(len(report), 57)
        self.assertEqual(report["010"]["shared"], 85)
        self.assertIn("1:2", report["010"]["protected"])
        ruth = unicodedata.normalize("NFD", verses["010"]["1:2"])
        self.assertIn("Μωα", "".join(c for c in ruth if not unicodedata.combining(c)))
        self.assertEqual(report["039"]["shared"], 73)
        self.assertIn("3:1", verses["039"])
        self.assertNotIn("019", verses)  # Esther numbering
        self.assertNotIn("055", verses)  # Theodotion
        self.assertEqual(wong.load(root), verses)


if __name__ == "__main__":
    unittest.main()
