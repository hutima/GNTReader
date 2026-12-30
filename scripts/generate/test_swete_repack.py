"""Read-only integration and unit tests for swete_repack."""
import copy
import os
from pathlib import Path
import sys
import unittest

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import swete_repack as pack
import swete_retag as retag

REPO = Path(os.environ.get('GNTREADER_ROOT', str(pack.REPO)))
SCRIPTS = pack.REPO / 'scripts/generate'

CACHE = REPO / '.generate-cache/lxx-syntax'


def chunks(root, work):
    return [pack.read(p) for p in sorted((root / 'chunks' / work).glob('*.json'))]


def replacements(new, ids, current=None):
    sents = retag.sentences(new)
    tags = {r['id']: r for c in current or [] for r in c['sentences']}
    return {i: dict(tags.get(i, dict(id=i, tags=' '.join('-' for _ in sents[i]['words']))),
                    wordFingerprint=retag.fingerprint(sents[i])) for i in ids}


@unittest.skipUnless(
    (CACHE / 'swete-backup/010').is_dir()
    and (CACHE / 'chunks/041').is_dir()
    and (CACHE / 'chunks/027').is_dir(),
    'local checkpoints unavailable',
)
class RepackTests(unittest.TestCase):
    def test_ruth_backup_to_current(self):
        backup = CACHE / 'swete-backup/010/.generate-cache/lxx-syntax'
        old = pack.read(backup / 'extracted/010.json')
        # State right after the Ruth 1:2 repair. Wave 3 later changed other verses.
        after = CACHE / 'swete-wave-backup/wave3/.generate-cache/lxx-syntax'
        if not after.is_dir():
            after = CACHE
        new = pack.read(after / 'extracted/010.json')
        original = chunks(backup, '010')
        current = chunks(after, '010')
        rows, pending = pack.plan(old, new, original, retag)
        self.assertEqual(pending, [3, 4])
        self.assertEqual(len(rows), 143)
        rep = replacements(new, pending, current)
        result = pack.build(old, new, original, rep, retag, SCRIPTS)
        self.assertEqual([len(c['sentences']) for c in result], [47, 33, 64, 1])
        self.assertEqual([c['batchId'] for c in result], [c['batchId'] for c in original])
        self.assertEqual([r for c in result for r in c['sentences']],
                         [r for c in current for r in c['sentences']])
        rep[3]['wordFingerprint'] = 'stale'
        with self.assertRaisesRegex(ValueError, 'Stale'):
            pack.build(old, new, original, rep, retag, SCRIPTS)

    def test_live_pilot_boundaries(self):
        for work, starts in (('010', ['1:1', '2:4', '3:1', '4:18']), ('041', ['1:1', '4:1'])):
            sents = retag.sentences(pack.read(CACHE / f'extracted/{work}.json'))
            live = chunks(CACHE, work)
            self.assertEqual([sents[c['sentences'][0]['id']]['words'][0]['verseKey'] for c in live], starts)

    def test_jonah_pilot_identity(self):
        old = pack.read(CACHE / 'extracted/041.json')
        original = chunks(CACHE, '041')
        result = pack.build(old, old, original, {}, retag, SCRIPTS)
        self.assertEqual(result, original)

    def test_027_eight_inserted_verses(self):
        root = CACHE / 'swete-insertion-backup/.generate-cache/lxx-syntax'
        if not root.is_dir():
            root = CACHE
        old = pack.read(root / 'extracted/027.json')
        original = chunks(root, '027')
        new = copy.deepcopy(old)
        # Synthetic sentences model eight inserted verses after an existing sentence.
        paragraph = next(p for p in new['paragraphs']
                         if any(w['verseKey'] == '118:36'
                                for s in p['sentences'] for w in s['words']))
        pos = next(i for i, s in enumerate(paragraph['sentences'])
                   if s['words'][0]['verseKey'] == '118:36')
        first_id = paragraph['sentences'][pos]['id']
        template = paragraph['sentences'][pos]
        inserted = []
        for verse in range(28, 36):
            sentence = copy.deepcopy(template)
            for word in sentence['words']:
                word['verseKey'] = f'118:{verse}'
            inserted.append(sentence)
        paragraph['sentences'][pos:pos] = inserted
        for i, sentence in enumerate((s for p in new['paragraphs'] for s in p['sentences']), 1):
            sentence['id'] = i
        rows, pending = pack.plan(old, new, original, retag)
        self.assertEqual(pending, list(range(first_id, first_id + 8)))
        self.assertEqual(len(rows), len(retag.sentences(old)))
        with self.assertRaisesRegex(ValueError, 'Replacement IDs'):
            pack.build(old, new, original, {}, retag, SCRIPTS)
        result = pack.build(old, new, original, replacements(new, pending), retag, SCRIPTS)
        expected = pack_batches_ids(new)
        self.assertEqual([[r['id'] for r in c['sentences']] for c in result], expected)
        self.assertEqual([r['id'] for c in result for r in c['sentences']],
                         list(retag.sentences(new)))

    def test_ambiguous_pilot_cut_rejected(self):
        old = pack.read(CACHE / 'extracted/041.json')
        original = chunks(CACHE, '041')
        new = copy.deepcopy(old)
        boundary = original[1]['sentences'][0]['id']
        sentence = retag.sentences(new)[boundary]
        sentence['words'][0]['surface'] += '!'
        _, pending = pack.plan(old, new, original, retag)
        with self.assertRaisesRegex(ValueError, 'boundary'):
            pack.build(old, new, original, replacements(new, pending), retag, SCRIPTS)


class PortableRepackTests(unittest.TestCase):
    def _synthetic_pilot(self):
        sents = [
            dict(id=i, words=[dict(verseKey=f'1:{i}', chunkIdx=0, surface=f'w{i}',
                                   after='', lemma=f'l{i}', pos='noun', parsing='nom sg')])
            for i in range(1, 5)
        ]
        ex = dict(work='041', paragraphs=[dict(id=1, chapterLabel='1', wordCount=4, sentences=sents)])
        chunks_data = [
            dict(work='041', batchId='041_b0000', sentences=[dict(id=1, tags='1s'), dict(id=2, tags='1s')]),
            dict(work='041', batchId='041_b0001', sentences=[dict(id=3, tags='1s'), dict(id=4, tags='1s')]),
        ]
        return ex, chunks_data

    def test_pilot_boundary_preserved_on_interior_edit(self):
        old, original = self._synthetic_pilot()
        new = copy.deepcopy(old)
        new['paragraphs'][0]['sentences'][0]['words'][0]['surface'] = 'w1b'
        _, pending = pack.plan(old, new, original, retag)
        self.assertEqual(pending, [1])
        result = pack.build(old, new, original, replacements(new, pending), retag, SCRIPTS)
        self.assertEqual([[r['id'] for r in c['sentences']] for c in result], [[1, 2], [3, 4]])

    def test_pilot_boundary_edit_rejected(self):
        old, original = self._synthetic_pilot()
        new = copy.deepcopy(old)
        new['paragraphs'][0]['sentences'][2]['words'][0]['surface'] = 'w3b'
        _, pending = pack.plan(old, new, original, retag)
        with self.assertRaisesRegex(ValueError, 'boundary'):
            pack.build(old, new, original, replacements(new, pending), retag, SCRIPTS)

        # Reviewed opt-in maps the cut by position while the verses still match.
        rep = replacements(new, pending)
        result = pack.build(old, new, original, rep, retag, SCRIPTS, reviewed_boundaries=True)
        self.assertEqual([[r['id'] for r in c['sentences']] for c in result], [[1, 2], [3, 4]])
        moved = copy.deepcopy(new)
        moved['paragraphs'][0]['sentences'][2]['words'][0]['verseKey'] = '1:9'
        with self.assertRaisesRegex(ValueError, 'boundary'):
            pack.build(old, moved, original, replacements(moved, pending), retag, SCRIPTS, reviewed_boundaries=True)


def pack_batches_ids(work):
    return [[s['id'] for p in b['paragraphs'] for s in p['sentences']]
            for b in pack.pack_batches(work, SCRIPTS)]


if __name__ == '__main__':
    unittest.main()
