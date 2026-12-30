"""Plan and stage changed-book syntax checkpoints without modifying inputs."""
import argparse
import ast
import json
from pathlib import Path
import sys

REPO = Path(__file__).resolve().parents[2]
PILOTS = {'010', '041'}


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def pack_batches(work, scripts):
    # Load only the original pure packing function. The workflow itself dispatches agents.
    tree = ast.parse((scripts / 'lxx-syntax-workflow.py').read_text(encoding='utf-8'))
    fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'pack_batches')
    scope = {'BATCH_WORDS': 2200, 'MAX_PARA_WORDS': 2750}
    exec(compile(ast.Module(body=[fn], type_ignores=[]), '<workflow pack_batches>', 'exec'), scope)
    return scope['pack_batches'](work)


def plan(old, new, chunks, retag):
    return retag.rebuild(old, new, chunks, {})


def pilot_batches(old, new, chunks, rows, retag, reviewed_boundaries=False):
    # Transfer each historical cut only when its two flanking sentences survive
    # uniquely and remain adjacent. Ambiguous cuts need separate review. After that
    # review, reviewed_boundaries maps a cut by position, provided the sentence count
    # is unchanged and both flanking sentences still cover the same verses.
    before = retag.sentences(old)
    after = retag.sentences(new)
    old_ids, new_ids = list(before), list(after)
    flat = [r['id'] for c in chunks for r in c['sentences']]
    if flat != old_ids:
        raise ValueError('Pilot checkpoints must be in original extraction order')
    expected = [f"{old['work']}_b{i:04d}" for i in range(len(chunks))]
    if [c['batchId'] for c in chunks] != expected:
        raise ValueError('Invalid pilot batch sequence')
    index = {}
    for i, sid in enumerate(new_ids):
        index.setdefault(retag.signature(after[sid]), []).append(i)
    cuts = [0]
    offset = 0
    for chunk in chunks[:-1]:
        offset += len(chunk['sentences'])
        if not 0 < offset < len(old_ids):
            raise ValueError('Empty pilot batch')
        left = index.get(retag.signature(before[old_ids[offset - 1]]), [])
        right = index.get(retag.signature(before[old_ids[offset]]), [])
        if len(left) != 1 or len(right) != 1 or left[0] + 1 != right[0]:
            verses = lambda s: [w['verseKey'] for w in (s['words'][0], s['words'][-1])]
            if not (reviewed_boundaries and len(old_ids) == len(new_ids) and all(
                    verses(before[old_ids[i]]) == verses(after[new_ids[i]]) for i in (offset - 1, offset))):
                raise ValueError('Ambiguous historical pilot boundary')
            right = [offset]
        cuts.append(right[0])
    cuts.append(len(new_ids))
    if any(a >= b for a, b in zip(cuts, cuts[1:])):
        raise ValueError('Invalid historical pilot cuts')
    return [dict(work=new['work'], batchId=bid, sentences=rows[a:b])
            for bid, a, b in zip(expected, cuts, cuts[1:])]


def build(old, new, chunks, replacements, retag, scripts, reviewed_boundaries=False):
    _, pending = plan(old, new, chunks, retag)
    if set(replacements) != set(pending):
        raise ValueError(f'Replacement IDs must equal pending IDs: {pending}')
    rows, missing = retag.rebuild(old, new, chunks, replacements)
    if missing:
        raise ValueError('Incomplete replacements')
    if new['work'] in PILOTS:
        return pilot_batches(old, new, chunks, rows, retag, reviewed_boundaries)
    by_id = {r['id']: r for r in rows}
    return [dict(work=new['work'], batchId=b['batchId'],
                 sentences=[by_id[s['id']] for p in b['paragraphs'] for s in p['sentences']])
            for b in pack_batches(new, scripts)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--scripts', type=Path, default=REPO / 'scripts/generate')
    for name in ('old', 'new', 'chunks'):
        parser.add_argument('--' + name, type=Path, required=True)
    parser.add_argument('--replacements', type=Path)
    parser.add_argument('--output', type=Path, help='New directory for staged checkpoints')
    args = parser.parse_args()
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(args.scripts))
    import swete_retag as retag
    old, new = read(args.old), read(args.new)
    chunks = [read(p) for p in sorted(args.chunks.glob('*.json'))]
    _, pending = plan(old, new, chunks, retag)
    if args.output is None:
        if args.replacements:
            parser.error('--replacements requires --output')
        sents = retag.sentences(new)
        print(json.dumps([dict(id=i, wordFingerprint=retag.fingerprint(sents[i]))
                          for i in pending]))
        return
    replacements = {}
    for row in read(args.replacements) if args.replacements else []:
        if row['id'] in replacements:
            raise ValueError('Duplicate replacement')
        replacements[row['id']] = row
    batches = build(old, new, chunks, replacements, retag, args.scripts)
    # Exclusive directory staging avoids overwriting live workflow checkpoints.
    args.output.mkdir(parents=False, exist_ok=False)
    for batch in batches:
        with (args.output / (batch['batchId'] + '.json')).open('x', encoding='utf-8') as f:
            json.dump(batch, f, ensure_ascii=False)
    print(f'Staged {len(batches)} batches')


if __name__ == '__main__':
    main()
