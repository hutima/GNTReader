"""Read-only Swete integrity checks. Python 3 standard library."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import unicodedata

ROLES = ('s', 'v', 'o', 'o2', 'io', 'p', 'vc', 'adv', 'aux')
TAG = re.compile(r'([1-9][0-9]*)(s|v|o|o2|io|p|vc|adv|aux)')


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def fingerprint(text):
    h = 2166136261
    for byte in text.encode('utf-8'):
        h = ((h ^ byte) * 16777619) & 0xffffffff
    return format(h, 'x')


def signature(words):
    return json.dumps(words, sort_keys=True, ensure_ascii=False, separators=(',', ':'))


def lexical_key(lemma, pos):
    if pos in ('participle', 'infinitive'):
        pos = 'verb'
    return pos + '|' + unicodedata.normalize('NFC', lemma.strip().lower()).replace('ς', 'σ')


def sentences(extraction, errors):
    rows = {}
    for para in extraction['paragraphs']:
        for sent in para['sentences']:
            sid = sent['id']
            if type(sid) is not int or sid in rows or not sent['words']:
                errors['sentence_id_or_empty'] += 1
            rows[sid] = sent['words']
    return rows


def tags_for(directory, work, rows, errors):
    tags = {}
    files = sorted(directory.glob('*.json'))
    if not files:
        errors['missing_chunks'] += 1
    for file in files:
        chunk = read(file)
        if chunk.get('work') != work or chunk.get('batchId') != file.stem:
            errors['chunk_identity'] += 1
        for row in chunk['sentences']:
            sid = row['id']
            if sid in tags or sid not in rows:
                errors['duplicate_or_unknown_tag_id'] += 1
                continue
            parts = row['tags'].split()
            if len(parts) != len(rows[sid]):
                errors['tag_length'] += 1
            if any(t != '-' and not TAG.fullmatch(t) for t in parts):
                errors['invalid_role'] += 1
            tags[sid] = parts
    errors['missing_tag_ids'] += len(set(rows) - set(tags))
    return tags


def verify(ex, morph, syntax, chunks, work, glossary=None, source=None):
    """Check one work. Missing optional inputs are reported by the caller."""
    errors, counts = Counter(), Counter()
    if ex.get('work') != work or morph.get('work') != work:
        errors['work_identity'] += 1
    rows = sentences(ex, errors)
    tags = tags_for(chunks, work, rows, errors)
    verses = ex['verses']
    mv = morph['verses']
    if source is None:
        counts['source_unavailable'] += 1
    else:
        if source.get('revision') != morph.get('textRevision'):
            errors['source_revision'] += 1
        if source.get('work') != work:
            errors['source_work'] += 1
        original = source.get('original', {})
        for key, meta in verses.items():
            if key not in original or fingerprint(original[key]) != meta['fingerprint']:
                errors['source_fingerprint'] += 1
        if set(original) != set(verses):
            errors['source_verse_set'] += 1
    if set(mv) - set(verses):
        errors['extra_morph_verses'] += len(set(mv) - set(verses))
    seen = set()
    verse_order = {key: i for i, key in enumerate(verses)}
    previous = (-1, -1)
    expected = {k: [0] * (2 * v['chunkCount']) for k, v in verses.items()}
    rules, clauses = [], []
    rule_index = {}
    for sid, words in rows.items():
        counts['sentences'] += 1
        local = {}
        parts = tags.get(sid, [])
        for i, word in enumerate(words):
            counts['words'] += 1
            key, idx = word['verseKey'], word['chunkIdx']
            if key not in verses or type(idx) is not int or not 0 <= idx < verses[key]['chunkCount']:
                errors['word_position'] += 1
                continue
            position = (verse_order[key], idx)
            if position <= previous:
                errors['word_order'] += 1
            previous = position
            if (key, idx) in seen:
                errors['duplicate_word_position'] += 1
            seen.add((key, idx))
            ids = mv.get(key, [None, []])[1]
            mid = ids[idx] if idx < len(ids) else 0
            if not mid:
                counts['unannotated_words'] += 1
                if word.get('lemma') or word.get('pos') or word.get('parsing'):
                    errors['missing_morph_entry'] += 1
            elif type(mid) is not int or not 1 <= mid <= len(morph['entries']):
                errors['morph_id'] += 1
            else:
                lemma, parsing, pos, confidence = morph['entries'][mid-1]
                if (lemma, pos, parsing) != (word['lemma'], word['pos'], word['parsing']):
                    errors['morph_word_mismatch'] += 1
                if confidence == 'low':
                    counts['low_confidence'] += 1
                elif glossary is None:
                    counts['gloss_unchecked'] += 1
                elif glossary.get(lexical_key(lemma, pos)):
                    counts['dictionary_gloss'] += 1
                elif pos == 'propernoun':
                    counts['transliterated_name'] += 1
                else:
                    counts['gloss_unavailable'] += 1
            if i >= len(parts) or parts[i] == '-':
                counts['unroled'] += 1
                continue
            match = TAG.fullmatch(parts[i])
            if not match:
                continue
            num, role = match.groups()
            if num not in local:
                local[num] = (len(clauses) + 1, [])
                clauses.append(0)
            clause, sequence = local[num]
            sequence.append(role)
            expected[key][2*idx:2*idx+2] = [clause, ROLES.index(role)+1]
            counts['roled'] += 1
        for clause, sequence in local.values():
            collapsed = []
            for role in sequence:
                if not collapsed or collapsed[-1] != role:
                    collapsed.append(role)
            rule = '-'.join(r.upper() for r in collapsed)
            if rule not in rule_index:
                rules.append(rule)
                rule_index[rule] = len(rules)
            clauses[clause-1] = rule_index[rule]
    counts['verses'] = len(verses)
    used_verses = {key for key, _ in seen}
    for key, meta in verses.items():
        if key not in mv:
            counts['missing_morph_verses'] += 1
            if key in used_verses:
                errors['missing_morph_verse_with_words'] += 1
        if key in mv:
            fp, ids = mv[key]
            if fp != meta['fingerprint'] or len(ids) != meta['chunkCount']:
                errors['morph_fingerprint_or_length'] += 1
            for idx, mid in enumerate(ids):
                if mid and (key, idx) not in seen:
                    errors['annotated_position_missing'] += 1
    if syntax is None:
        counts['uncompiled'] += 1
    else:
        if syntax.get('textRevision') != morph.get('textRevision'):
            errors['compiled_text_revision'] += 1
        if syntax.get('work') != work or syntax.get('version') != 1:
            errors['syntax_identity'] += 1
        if syntax.get('rules') != rules or syntax.get('clauses') != clauses:
            errors['compiled_rules_or_clauses'] += 1
        sv = syntax['verses']
        expected_keys = {k for k, v in expected.items() if any(v)}
        if set(sv) != expected_keys:
            errors['compiled_verse_set'] += 1
        for key in expected_keys & set(sv):
            if sv[key] != [verses[key]['fingerprint'], expected[key]]:
                errors['compiled_verse_pairs_or_fingerprint'] += 1
    return +errors, counts


def compare_prior(old, new, old_chunks, new_chunks, work):
    """Compare all exact unique word sequences, including their positions and tags."""
    errors, counts = Counter(), Counter()
    a, b = sentences(old, errors), sentences(new, errors)
    ta, tb = tags_for(old_chunks, work, a, errors), tags_for(new_chunks, work, b, errors)
    index = {}
    for sid, words in a.items():
        index.setdefault(signature(words), []).append(sid)
    freq = Counter(signature(w) for w in b.values())
    for sid, words in b.items():
        sig = signature(words)
        matches = index.get(sig, [])
        if len(matches) == 1 and freq[sig] == 1:
            counts['reusable_sentences'] += 1
            if ta.get(matches[0]) != tb.get(sid):
                errors['reused_tags_changed'] += 1
        else:
            counts['changed_or_ambiguous_sentences'] += 1
    return +errors, counts


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--root', required=True, type=Path)
    p.add_argument('--replacements', type=Path, help='optional retag chunk with replacement sentence rows (one work only)')
    p.add_argument('--prior', type=Path, help='backup root containing .generate-cache and public')
    p.add_argument('works', nargs='*', help='zero-padded work IDs; default all extracted')
    args = p.parse_args()
    root = args.root
    cache = root / '.generate-cache/lxx-syntax'
    glossary_path = root / 'src/io/lxx-glosses/corpus.json'
    glossary = read(glossary_path) if glossary_path.exists() else None
    works = args.works or sorted(p.stem for p in (cache/'extracted').glob('*.json') if re.fullmatch(r'[0-9]{3}', p.stem))
    if args.replacements and len(works) != 1:
        p.error('--replacements requires exactly one work')
    total = Counter()
    failed = False
    for work in works:
        if not re.fullmatch(r'[0-9]{3}', work):
            p.error('work IDs must be three digits')
        try:
            ex = read(cache/'extracted'/f'{work}.json')
            morph = read(root/'public/lxx-morph'/f'{work}.json')
            sp = root/'public/lxx-syntax'/f'{work}.json'
            so = cache/'swete'/f'{work}.json'
            errors, counts = verify(ex, morph, read(sp) if sp.exists() else None,
                                    cache/'chunks'/work, work, glossary, read(so) if so.exists() else None)
            if so.exists():
                src = read(so)
                relative = Path(src.get('path', ''))
                if relative.is_absolute() or '..' in relative.parts or not relative.parts:
                    errors['source_path'] += 1
                elif (root / relative).is_file():
                    if hashlib.sha256((root / relative).read_bytes()).hexdigest() != src.get('sha256'):
                        errors['source_file_hash'] += 1
                else:
                    counts['source_file_unavailable'] += 1
            if args.replacements:
                replacement = read(args.replacements)
                rows = sentences(ex, errors)
                actual = tags_for(cache/'chunks'/work, work, rows, errors)
                if replacement.get('work') != work:
                    errors['replacement_work'] += 1
                seen_ids = set()
                for row in replacement['sentences']:
                    sid = row['id']
                    if sid in seen_ids or sid not in rows:
                        errors['replacement_id'] += 1
                        continue
                    seen_ids.add(sid)
                    if row['tags'].split() != actual.get(sid):
                        errors['replacement_tags'] += 1
                    if 'wordFingerprint' in row:
                        encoded = json.dumps(rows[sid], ensure_ascii=False, sort_keys=True).encode('utf-8')
                        if hashlib.sha256(encoded).hexdigest() != row['wordFingerprint']:
                            errors['replacement_fingerprint'] += 1
                    else:
                        counts['replacement_fingerprint_unavailable'] += 1
                counts['replacement_sentences'] += len(seen_ids)
            if args.prior:
                pc = args.prior/'.generate-cache/lxx-syntax'
                if (pc/'extracted'/f'{work}.json').exists() and (pc/'chunks'/work).is_dir():
                    e, c = compare_prior(read(pc/'extracted'/f'{work}.json'), ex,
                                         pc/'chunks'/work, cache/'chunks'/work, work)
                    errors.update(e)
                    counts.update(c)
                    if args.replacements:
                        old_rows = sentences(read(pc/'extracted'/f'{work}.json'), errors)
                        new_rows = sentences(ex, errors)
                        old_freq = Counter(signature(w) for w in old_rows.values())
                        new_freq = Counter(signature(w) for w in new_rows.values())
                        needed = {sid for sid, w in new_rows.items()
                                  if old_freq[signature(w)] != 1 or new_freq[signature(w)] != 1}
                        if not needed <= seen_ids:
                            errors['missing_replacement'] += len(needed - seen_ids)
                else:
                    counts['prior_chunks_unavailable'] += 1
            errors = +errors
            print(work, dict(counts), 'errors', dict(errors))
            total.update(counts)
            failed |= bool(errors)
        except (OSError, ValueError, KeyError, IndexError, TypeError) as exc:
            print(work, 'invalid or missing input:', str(exc)[:160])
            failed = True
    print('TOTAL', dict(total))
    return int(failed or not works)


if __name__ == '__main__':
    raise SystemExit(main())
