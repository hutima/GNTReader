import json, tempfile, unittest
from pathlib import Path
import lxx_text as T

XML = '''<TEI><text><body><div type="edition">
<div type="textpart" subtype="chapter" n="1">
  <div type="textpart" subtype="verse" n="1"><p>καὶ <note type="marginal">Α</note> εἶπεν <lb n="2"/>
    ὁ θεὸς &lt;α&gt;.</p></div>
  <lg><l>τίτλος</l></lg>
  <div type="textpart" subtype="verse" n="2"><p>ἐν ἀρ<pb n="3"/>χῆ</p></div>
  <div type="textpart" subtype="verse" n="4"><p></p></div>
</div>
<div type="textpart" subtype="chapter" n="2"><lg><l>α</l><l> </l><l>β</l></lg></div>
</div></body></text></TEI>
'''


class XmlText(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        (self.root / 'public/lxx').mkdir(parents=True)
        (self.root / 'scripts/generate').mkdir(parents=True)
        self.file = self.root / 'public/lxx/tlg0527.tlg099.x.xml'
        self.file.write_text(XML)
        T.save_record({'works': {}}, self.root)

    def read(self):
        return {v.key: v.text for v in T.verses(self.file.read_bytes())}

    def test_reads_what_the_reader_shows(self):
        self.assertEqual(self.read(), {
            '1:1': 'καὶ εἶπεν ὁ θεὸς <α>.', '1:2': 'ἐν ἀρχῆ', '1:4': '', '2:1': 'α', '2:2': 'β'})

    def test_edits_keep_notes_and_breaks(self):
        T.write_texts('099', {'1:1': 'Καὶ εἶπε ὁ θεός & <β>.', '1:2': 'ἐν τῇ ἀρχῇ', '1:4': 'νέον', '2:2': 'γ'}, self.root)
        self.assertEqual(self.read(), {
            '1:1': 'Καὶ εἶπε ὁ θεός & <β>.', '1:2': 'ἐν τῇ ἀρχῇ', '1:4': 'νέον', '2:1': 'α', '2:2': 'γ'})
        raw = self.file.read_text()
        for tag in ('<note type="marginal">Α</note>', '<lb n="2"/>', '<pb n="3"/>', '<l>τίτλος</l>'):
            self.assertEqual(raw.count(tag), 1)

    def test_joining_and_splitting_words_across_markup(self):
        for text in ('καὶεἶπεν ὁ θεὸς <α>.', 'κα ὶ εἶ πενὁ', 'ὁ', 'πρὸ καὶ εἶπεν ὁ θεὸς <α>. τέλος'):
            T.write_texts('099', {'1:1': text}, self.root)
            self.assertEqual(self.read()['1:1'], text)

    def test_replace_records_the_pair_and_refuses_doubt(self):
        T.replace_once('099', '1:2', 'ἀρχῆ', 'ἀρχῇ', self.root)
        self.assertEqual(self.read()['1:2'], 'ἐν ἀρχῇ')
        self.assertEqual(T.record(self.root)['works']['099']['corrections'], {'1:2': [['ἀρχῆ', 'ἀρχῇ']]})
        before = self.file.read_bytes()
        for args in (('1:2', 'λόγος', 'x'), ('1:1', 'ε', 'x')):
            with self.assertRaises(ValueError):
                T.replace_once('099', *args, self.root)
        with self.assertRaises(ValueError):
            T.write_texts('099', {'9:9': 'α'}, self.root)
        self.assertEqual(self.file.read_bytes(), before)

    def test_insert(self):
        T.insert_verse('099', '1:2', '3', 'τρίτον', self.root)
        self.assertEqual(list(self.read())[:4], ['1:1', '1:2', '1:3', '1:4'])
        self.assertEqual(T.record(self.root)['works']['099']['restored'], [['1:2', '3', 'τρίτον']])
        with self.assertRaises(ValueError):
            T.insert_verse('099', '1:2', '3', 'πάλιν', self.root)

    def test_fingerprint_matches_the_reader(self):
        root = Path(__file__).resolve().parents[2]
        rows = json.loads((root / 'public/lxx-morph/041.json').read_text())['verses']
        texts = {v.key: v.text for v in T.verses(T.xml_path('041').read_bytes())}
        self.assertTrue(rows)
        for key, (fingerprint, ids) in rows.items():
            self.assertEqual((fingerprint, len(ids)), (T.fingerprint(texts[key]), len(texts[key].split(' '))))


if __name__ == '__main__':
    unittest.main()
