import json
import os
from pathlib import Path
import unittest

from lxx_text import record
from swete_consensus import propose
from swete_sources import load


class ConsensusTests(unittest.TestCase):
    @unittest.skipUnless(os.environ.get('SWETE_REPO'), 'requires pinned local reader exports')
    def test_real_ruth(self):
        root = Path(os.environ['SWETE_REPO'])
        export = json.loads((root / '.generate-cache/lxx-syntax/swete/010.json').read_text())
        check = json.loads(Path(__file__).with_name('swete-evidence.json').read_text())
        witness = load(root)['010']
        # The scan's wording of 1:2: undo the recorded corrections, last first.
        scan = export['base']['1:2']
        for before, after in reversed(record(root)['works']['010']['corrections']['1:2']):
            self.assertEqual(scan.count(after), 1)
            scan = scan.replace(after, before)
        baseline = dict(export, base={**export['base'], '1:2': scan}, protectedVerses=[])
        repairs = propose(baseline, witness, check)
        self.assertEqual(list(repairs), ['1:2'])
        self.assertEqual(len(repairs['1:2']), 3)
        text = baseline['base']['1:2']
        for before, after in repairs['1:2']:
            self.assertEqual(text.count(before), 1)
            text = text.replace(before, after, 1)
        self.assertIn('Μααλὼν καὶ Κελαιών', text)
        self.assertIn('ἤλθοσαν εἰς ἀγρὸν Μωὰβ καὶ ἦσαν ἐκεῖ', text)
        # Wave 17 also joined breathing marks that stood apart from their capital (᾿Α to Ἀ).
        for before, after in (('\u1fbf\u0391', '\u1f08'), ('\u1fbf\u0395', '\u1f18')):
            self.assertEqual(text.count(before), 1)
            text = text.replace(before, after)
        self.assertEqual(text, export['base']['1:2'])
        self.assertEqual(propose(export, witness, check), {})
        with self.assertRaises(ValueError):
            propose(dict(baseline, protectedVerses=['1:2']), witness, check)
        with self.assertRaises(ValueError):
            propose(baseline, {'1:2': witness['1:2'].replace('Κελαιών', 'ἦσαν')}, check)
