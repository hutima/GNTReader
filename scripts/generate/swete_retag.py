"""Conservative checkpoint reuse for extracted LXX works. No repository writes."""
import argparse
from hashlib import sha256
import json
import re
from pathlib import Path


def sentences(extraction):
    rows = {}
    for paragraph in extraction['paragraphs']:
        for sentence in paragraph['sentences']:
            sid = sentence['id']
            if type(sid) is not int or sid in rows or not sentence['words']:
                raise ValueError('Invalid or duplicate sentence ID or empty sentence')
            rows[sid] = sentence
    return rows


def signature(sentence):
    # Include all word fields, including verse, chunk index, punctuation and morphology.
    return json.dumps(sentence['words'], ensure_ascii=False, sort_keys=True)


def fingerprint(sentence):
    return sha256(signature(sentence).encode("utf-8")).hexdigest()


def validate_row(row, sentence):
    if row.get('id') is None or not isinstance(row.get('tags'), str):
        raise ValueError('Invalid tag row')
    if any(not re.fullmatch(r"-|[1-9][0-9]*(?:s|v|o|o2|io|p|vc|adv|aux)", tag) for tag in row["tags"].split()):
        raise ValueError(f"Invalid tag S{sentence['id']}")
    if len(row['tags'].split()) != len(sentence['words']):
        raise ValueError(f"Tag count mismatch S{sentence['id']}")


def rebuild(old, new, chunks, replacements, pilots=()):
    """Return rows in new extraction order and IDs requiring replacement.

    chunks are decoded checkpoint objects. replacements are validated tag rows
    keyed by NEW sentence ID. Pilot IDs refer to OLD sentences.
    """
    if old['work'] != new['work']:
        raise ValueError('Work mismatch')
    before, after = sentences(old), sentences(new)
    tags = {}
    for chunk in chunks:
        if chunk['work'] != old['work']:
            raise ValueError('Chunk work mismatch')
        for row in chunk['sentences']:
            sid = row['id']
            if sid not in before or sid in tags:
                raise ValueError(f'Unknown or duplicate old ID {sid}')
            validate_row(row, before[sid])
            tags[sid] = row
    if set(tags) != set(before):
        raise ValueError('Incomplete old checkpoints')
    pilots = set(pilots)
    if not pilots <= set(before):
        raise ValueError('Unknown pilot ID')
    index = {}
    for sid, sentence in before.items():
        index.setdefault(signature(sentence), []).append(sid)
    new_counts = {}
    for sentence in after.values():
        key = signature(sentence)
        new_counts[key] = new_counts.get(key, 0) + 1
    if not set(replacements) <= set(after):
        raise ValueError('Unknown replacement ID')
    rows, pending, reused = [], [], set()
    for sid, sentence in after.items():
        key = signature(sentence)
        matches = index.get(key, [])
        if sid in replacements:
            row = replacements[sid]
            if row['id'] != sid:
                raise ValueError('Replacement ID mismatch')
            if row.get('wordFingerprint') != fingerprint(sentence):
                raise ValueError(f'Stale replacement S{sid}')
            validate_row(row, sentence)
            row = {k: v for k, v in row.items() if k != 'wordFingerprint'}
        elif len(matches) == 1 and new_counts[key] == 1:
            old_id = matches[0]
            row = dict(tags[old_id], id=sid)
            reused.add(old_id)
        else:
            pending.append(sid)
            continue
        rows.append(row)
    # A pilot may only survive through exact reuse, even if a replacement exists.
    if not pilots <= reused:
        raise ValueError('Pilot changed or replaced; preserve original and review separately')
    return rows, pending


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('old', 'new', 'chunks', 'replacements', 'output'):
        parser.add_argument('--' + name, required=True, type=Path)
    parser.add_argument('--pilots', type=Path, help='JSON array of old sentence IDs')
    args = parser.parse_args()
    read = lambda p: json.loads(p.read_text(encoding='utf-8'))
    old, new = read(args.old), read(args.new)
    chunks = [read(p) for p in sorted(args.chunks.glob('*.json'))]
    replacements = {}
    for row in read(args.replacements):
        if row['id'] in replacements:
            raise ValueError('Duplicate replacement')
        replacements[row['id']] = row
    rows, pending = rebuild(old, new, chunks, replacements, read(args.pilots) if args.pilots else ())
    if pending:
        raise SystemExit(f'Replacements required for sentence IDs {pending}')
    # Exclusive new directory prevents overwriting checkpoints or pilots.
    args.output.mkdir(parents=False, exist_ok=False)
    for start in range(0, len(rows), 120):
        batch = f"{new['work']}_b{start // 120:04d}"
        payload = dict(work=new['work'], batchId=batch, sentences=rows[start:start + 120])
        (args.output / (batch + '.json')).write_text(json.dumps(payload, ensure_ascii=False), encoding='utf-8')


if __name__ == '__main__':
    main()
